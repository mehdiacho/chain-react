import type { RtcSignalPayload } from "../shared/types";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: "stun:stun.l.google.com:19302" },
];

interface PeerEntry {
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  analyser: AnalyserNode | null;
  source: MediaStreamAudioSourceNode | null;
  pendingIce: RTCIceCandidateInit[];
}

export class VoiceManager {
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private peers = new Map<string, PeerEntry>();
  private myId: string | null = null;
  private muted = false;
  private active = false;
  private meterTimer: number | null = null;

  constructor(
    private sendSignal: (to: string, signal: RtcSignalPayload) => void,
    private onSpeakingChange: (speakingIds: Set<string>) => void
  ) {}

  isJoined(): boolean {
    return this.active;
  }

  isMuted(): boolean {
    return this.muted;
  }

  async join(myPlayerId: string, activePeerIds: string[]): Promise<void> {
    if (this.active) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone not supported in this browser (HTTPS required).");
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    this.myId = myPlayerId;
    this.localStream = stream;
    this.muted = false;
    this.active = true;

    this.setupLocalMeter(stream);
    this.startMeterLoop();
    this.syncPeers(myPlayerId, activePeerIds);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  syncPeers(myPlayerId: string, voicePeerIds: string[]): void {
    if (!this.active || !this.localStream) return;
    this.myId = myPlayerId;
    const desired = new Set(voicePeerIds.filter((id) => id !== myPlayerId));

    // Close removed peers
    for (const [peerId] of this.peers) {
      if (!desired.has(peerId)) {
        this.closePeer(peerId);
      }
    }

    // Create connections for new peers (deterministic initiator: lexicographically smaller ID offers)
    for (const peerId of desired) {
      if (!this.peers.has(peerId)) {
        const shouldOffer = myPlayerId < peerId;
        void this.createPeer(peerId, shouldOffer);
      }
    }
  }

  async handleSignal(fromId: string, signal: RtcSignalPayload): Promise<void> {
    if (!this.active || !this.localStream) return;

    let entry = this.peers.get(fromId);
    if (!entry) {
      entry = await this.createPeer(fromId, false);
    }
    const pc = entry.pc;

    try {
      if (signal.kind === "offer") {
        await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
        await this.flushIce(entry);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (answer.sdp) {
          this.sendSignal(fromId, { kind: "answer", sdp: answer.sdp });
        }
      } else if (signal.kind === "answer") {
        if (pc.signalingState === "have-local-offer") {
          await pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
          await this.flushIce(entry);
        }
      } else if (signal.kind === "ice") {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(signal.candidate);
        } else {
          entry.pendingIce.push(signal.candidate);
        }
      }
    } catch {
      // Ignore transient signaling races on disconnect
    }
  }

  leave(): void {
    this.active = false;
    this.muted = false;

    if (this.meterTimer !== null) {
      window.clearInterval(this.meterTimer);
      this.meterTimer = null;
    }

    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }

    if (this.localSource) {
      try {
        this.localSource.disconnect();
      } catch {
        // Ignore
      }
      this.localSource = null;
    }
    this.localAnalyser = null;

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }

    this.onSpeakingChange(new Set());
  }

  private async createPeer(
    peerId: string,
    shouldOffer: boolean
  ): Promise<PeerEntry> {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.setAttribute("playsinline", "true");

    const entry: PeerEntry = {
      pc,
      audioEl,
      analyser: null,
      source: null,
      pendingIce: [],
    };
    this.peers.set(peerId, entry);

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(peerId, {
          kind: "ice",
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (!stream) return;
      audioEl.srcObject = stream;
      void audioEl.play().catch(() => {
        // Autoplay may wait for gesture
      });
      this.attachRemoteMeter(entry, stream);
    };

    pc.onconnectionstatechange = () => {
      if (
        pc.connectionState === "failed" ||
        pc.connectionState === "closed"
      ) {
        this.closePeer(peerId);
      }
    };

    if (shouldOffer) {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (offer.sdp) {
          this.sendSignal(peerId, { kind: "offer", sdp: offer.sdp });
        }
      } catch {
        // Ignore
      }
    }

    return entry;
  }

  private async flushIce(entry: PeerEntry): Promise<void> {
    while (entry.pendingIce.length > 0) {
      const cand = entry.pendingIce.shift()!;
      try {
        await entry.pc.addIceCandidate(cand);
      } catch {
        // Ignore
      }
    }
  }

  private closePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.peers.delete(peerId);
    try {
      entry.source?.disconnect();
    } catch {
      // Ignore
    }
    entry.audioEl.srcObject = null;
    entry.pc.close();
  }

  private ensureAudioContext(): AudioContext | null {
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === "suspended") {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private setupLocalMeter(stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      this.localSource = ctx.createMediaStreamSource(stream);
      this.localAnalyser = ctx.createAnalyser();
      this.localAnalyser.fftSize = 256;
      this.localSource.connect(this.localAnalyser);
    } catch {
      // Ignore meter setup failures
    }
  }

  private attachRemoteMeter(entry: PeerEntry, stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx || entry.analyser) return;
    try {
      entry.source = ctx.createMediaStreamSource(stream);
      entry.analyser = ctx.createAnalyser();
      entry.analyser.fftSize = 256;
      entry.source.connect(entry.analyser);
    } catch {
      // Ignore
    }
  }

  private sampleLevel(analyser: AnalyserNode | null): number {
    if (!analyser) return 0;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      const dev = Math.abs(data[i] - 128);
      if (dev > peak) peak = dev;
    }
    return peak;
  }

  private startMeterLoop(): void {
    if (this.meterTimer !== null) return;
    this.meterTimer = window.setInterval(() => {
      if (!this.active) return;
      const speaking = new Set<string>();
      if (this.myId && !this.muted && this.sampleLevel(this.localAnalyser) > 10) {
        speaking.add(this.myId);
      }
      for (const [peerId, entry] of this.peers) {
        if (this.sampleLevel(entry.analyser) > 10) {
          speaking.add(peerId);
        }
      }
      this.onSpeakingChange(speaking);
    }, 120);
  }
}
