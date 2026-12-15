import { useEffect, useRef, useState } from "react";
import { applyWaveToBoard, canPlaceOrb, criticalMass } from "../../shared/engine";
import {
  COLOR_PALETTE,
  PLAYER_COLORS,
  type Cell,
  type ExplosionWave,
  type MoveEvent,
  type PlayerColor,
  type RoomState,
} from "../../shared/types";
import { soundEngine } from "../audio";

interface BoardCanvasProps {
  state: RoomState;
  activeControlPlayerId: string | null;
  lastMove: MoveEvent | null;
  onPlaceOrb: (row: number, col: number) => void;
  onAnimatingChange?: (animating: boolean) => void;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
}

const WAVE_DURATION_MS = 220;

export function BoardCanvas({
  state,
  activeControlPlayerId,
  lastMove,
  onPlaceOrb,
  onAnimatingChange,
}: BoardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverRef = useRef<{ row: number; col: number } | null>(null);
  const [chainBadge, setChainBadge] = useState<number>(0);

  const displayBoardRef = useRef<Cell[][]>(state.board);
  const activeWaveRef = useRef<{
    wave: ExplosionWave;
    startTime: number;
  } | null>(null);
  const waveQueueRef = useRef<ExplosionWave[]>([]);
  const finalBoardRef = useRef<Cell[][]>(state.board);
  const sparksRef = useRef<Spark[]>([]);
  const shakeRef = useRef<number>(0);
  const lastProcessedMoveIdRef = useRef<number>(0);
  const isAnimatingRef = useRef<boolean>(false);
  const badgeTimerRef = useRef<number | null>(null);

  const stateRef = useRef<RoomState>(state);
  stateRef.current = state;
  const controlIdRef = useRef<string | null>(activeControlPlayerId);
  controlIdRef.current = activeControlPlayerId;
  const lastMoveRef = useRef<MoveEvent | null>(lastMove);
  lastMoveRef.current = lastMove;
  const onAnimatingChangeRef = useRef(onAnimatingChange);
  onAnimatingChangeRef.current = onAnimatingChange;

  const clearBadgeTimer = () => {
    if (badgeTimerRef.current !== null) {
      window.clearTimeout(badgeTimerRef.current);
      badgeTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!isAnimatingRef.current) {
      displayBoardRef.current = state.board;
      finalBoardRef.current = state.board;
    }
  }, [state.board]);

  useEffect(() => {
    // Reset / lobby transition clears any in-flight animation cleanly
    if (!lastMove) {
      clearBadgeTimer();
      waveQueueRef.current = [];
      activeWaveRef.current = null;
      isAnimatingRef.current = false;
      displayBoardRef.current = stateRef.current.board;
      finalBoardRef.current = stateRef.current.board;
      setChainBadge(0);
      onAnimatingChangeRef.current?.(false);
      return;
    }

    if (lastMove.moveId === lastProcessedMoveIdRef.current) return;
    lastProcessedMoveIdRef.current = lastMove.moveId;

    clearBadgeTimer();
    const colorIdx = PLAYER_COLORS.indexOf(lastMove.color);
    soundEngine.playPlace(colorIdx >= 0 ? colorIdx : 0);

    finalBoardRef.current = stateRef.current.board;
    displayBoardRef.current = lastMove.boardAfterPlace;

    if (lastMove.waves.length === 0) {
      waveQueueRef.current = [];
      activeWaveRef.current = null;
      isAnimatingRef.current = false;
      displayBoardRef.current = stateRef.current.board;
      setChainBadge(0);
      onAnimatingChangeRef.current?.(false);
      if (lastMove.winnerId) soundEngine.playWin();
      return;
    }

    isAnimatingRef.current = true;
    onAnimatingChangeRef.current?.(true);
    waveQueueRef.current = [...lastMove.waves];
    activeWaveRef.current = null;
    setChainBadge(0);
  }, [lastMove]);

  useEffect(() => {
    let rafId = 0;

    const spawnSparks = (
      x: number,
      y: number,
      color: PlayerColor,
      count = 8
    ) => {
      const palette = COLOR_PALETTE[color];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
        const speed = 1.6 + Math.random() * 2.8;
        sparksRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: i % 3 === 0 ? "#191918" : palette.primary,
          alpha: 0.95,
          size: 2.2 + Math.random() * 2,
        });
      }
    };

    const drawMarble = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      radius: number,
      color: PlayerColor
    ) => {
      const p = COLOR_PALETTE[color];

      // Soft physical contact shadow on the matte ceramic plate
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(
        cx + radius * 0.16,
        cy + radius * 0.28,
        radius * 0.96,
        radius * 0.78,
        0,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = "rgba(25, 25, 24, 0.22)";
      ctx.fill();
      ctx.restore();

      // Glossy enamel marble body
      ctx.save();
      const grad = ctx.createRadialGradient(
        cx - radius * 0.32,
        cy - radius * 0.34,
        radius * 0.08,
        cx,
        cy,
        radius
      );
      grad.addColorStop(0, "#FFFFFF");
      grad.addColorStop(0.2, p.light);
      grad.addColorStop(0.62, p.primary);
      grad.addColorStop(1, p.dark);

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp physical rim
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(25, 25, 24, 0.22)";
      ctx.stroke();
      ctx.restore();
    };

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(render);
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const curState = stateRef.current;
      const { rows, cols } = curState;

      // Advance wave queue
      if (isAnimatingRef.current) {
        if (!activeWaveRef.current && waveQueueRef.current.length > 0) {
          const nextWave = waveQueueRef.current.shift()!;
          activeWaveRef.current = { wave: nextWave, startTime: now };
          soundEngine.playExplosion(nextWave.waveIndex);
          if (nextWave.waveIndex >= 1) {
            setChainBadge(nextWave.waveIndex + 1);
            shakeRef.current = Math.min(6, 1.8 + nextWave.waveIndex * 1.1);
          }

          const cellW = canvas.clientWidth / cols;
          const cellH = canvas.clientHeight / rows;
          for (const exp of nextWave.explosions) {
            spawnSparks(
              (exp.col + 0.5) * cellW,
              (exp.row + 0.5) * cellH,
              exp.color,
              8
            );
          }
        } else if (activeWaveRef.current) {
          const elapsed = now - activeWaveRef.current.startTime;
          if (elapsed >= WAVE_DURATION_MS) {
            displayBoardRef.current = applyWaveToBoard(
              displayBoardRef.current,
              activeWaveRef.current.wave,
              rows,
              cols
            );
            activeWaveRef.current = null;

            if (waveQueueRef.current.length === 0) {
              isAnimatingRef.current = false;
              displayBoardRef.current = finalBoardRef.current;
              onAnimatingChangeRef.current?.(false);
              const move = lastMoveRef.current;
              if (move?.eliminatedPlayerIds.length) {
                soundEngine.playElimination();
              }
              if (move?.winnerId) {
                soundEngine.playWin();
              }
              clearBadgeTimer();
              badgeTimerRef.current = window.setTimeout(() => {
                setChainBadge(0);
                badgeTimerRef.current = null;
              }, 900);
            }
          }
        }
      }

      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (
        canvas.width !== Math.round(cssW * dpr) ||
        canvas.height !== Math.round(cssH * dpr)
      ) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      if (shakeRef.current > 0.1) {
        ctx.translate(
          (Math.random() - 0.5) * shakeRef.current,
          (Math.random() - 0.5) * shakeRef.current
        );
        shakeRef.current *= 0.84;
      } else {
        shakeRef.current = 0;
      }

      const cellW = cssW / cols;
      const cellH = cssH / rows;
      const cellSize = Math.min(cellW, cellH);

      const activePlayer = curState.players[curState.currentTurnIndex];
      const activeColor: PlayerColor = activePlayer?.color ?? "red";
      const accent = COLOR_PALETTE[activeColor];

      // Warm matte ceramic pegboard base
      ctx.fillStyle = "#F5F2EB";
      ctx.fillRect(0, 0, cssW, cssH);

      // Draw milled cell sockets + hover highlight
      const hover = hoverRef.current;
      const board = displayBoardRef.current;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cellW;
          const y = r * cellH;
          const cx = x + cellW * 0.5;
          const cy = y + cellH * 0.5;
          const mass = criticalMass(r, c, rows, cols);
          const cell = board[r]?.[c];

          const isHovered =
            hover &&
            hover.row === r &&
            hover.col === c &&
            !isAnimatingRef.current &&
            controlIdRef.current &&
            canPlaceOrb(curState, controlIdRef.current, r, c);

          if (isHovered) {
            ctx.fillStyle = accent.bg;
            ctx.fillRect(x, y, cellW, cellH);
          }

          // Recessed circular dimple/socket
          const dimpleR = cellSize * 0.34;
          ctx.beginPath();
          ctx.arc(cx, cy, dimpleR, 0, Math.PI * 2);
          ctx.fillStyle = "#EAE5DA";
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "rgba(25, 25, 24, 0.08)";
          ctx.stroke();

          // Tiny capacity pips in bottom-right corner on empty cells (2, 3, or 4)
          if (!cell || cell.count === 0) {
            const pipR = Math.max(1.1, cellSize * 0.024);
            const pipGap = pipR * 3.1;
            const startX = x + cellW - 6 - (mass - 1) * pipGap;
            const py = y + cellH - 6;
            ctx.fillStyle = "rgba(25, 25, 24, 0.22)";
            for (let i = 0; i < mass; i++) {
              ctx.beginPath();
              ctx.arc(startX + i * pipGap, py, pipR, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      // Precision drafting grid lines
      ctx.strokeStyle = "#D5D0C4";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < cols; c++) {
        const x = Math.round(c * cellW) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH);
      }
      for (let r = 1; r < rows; r++) {
        const y = Math.round(r * cellH) + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
      }
      ctx.stroke();

      // Active-player hairline corner brackets inside board
      ctx.strokeStyle = accent.primary;
      ctx.lineWidth = 2.5;
      const bLen = 12;
      ctx.beginPath();
      ctx.moveTo(2, bLen);
      ctx.lineTo(2, 2);
      ctx.lineTo(bLen, 2);
      ctx.moveTo(cssW - bLen, 2);
      ctx.lineTo(cssW - 2, 2);
      ctx.lineTo(cssW - 2, bLen);
      ctx.moveTo(2, cssH - bLen);
      ctx.lineTo(2, cssH - 2);
      ctx.lineTo(bLen, cssH - 2);
      ctx.moveTo(cssW - bLen, cssH - 2);
      ctx.lineTo(cssW - 2, cssH - 2);
      ctx.lineTo(cssW - 2, cssH - bLen);
      ctx.stroke();

      const explodingSet = new Set<string>();
      if (activeWaveRef.current) {
        for (const exp of activeWaveRef.current.wave.explosions) {
          explodingSet.add(`${exp.row},${exp.col}`);
        }
      }

      const marbleR = cellSize * 0.205;
      const t = now * 0.001;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = board[r]?.[c];
          if (!cell || cell.count <= 0 || !cell.color) continue;
          if (explodingSet.has(`${r},${c}`)) continue;

          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          const mass = criticalMass(r, c, rows, cols);
          const isCritical = cell.count === mass - 1;
          const pal = COLOR_PALETTE[cell.color];

          // Tactile dashed warning ring when 1 away from critical mass
          if (isCritical) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(t * 1.4);
            ctx.beginPath();
            ctx.arc(0, 0, cellSize * 0.37, 0, Math.PI * 2);
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = pal.primary;
            ctx.lineWidth = 1.5;
            ctx.globalAlpha = 0.72;
            ctx.stroke();
            ctx.restore();
          }

          const jitterAmp = isCritical ? cellSize * 0.036 : cellSize * 0.006;
          const jx =
            Math.sin(t * (isCritical ? 36 : 4) + r * 3.1 + c * 1.7) * jitterAmp;
          const jy =
            Math.cos(t * (isCritical ? 41 : 3.5) + r * 1.9 + c * 2.9) * jitterAmp;

          if (cell.count === 1) {
            drawMarble(ctx, cx + jx, cy + jy, marbleR, cell.color);
          } else if (cell.count === 2) {
            const spin = t * (isCritical ? 3.8 : 1.4) + r + c;
            const spread = marbleR * 0.72;
            drawMarble(
              ctx,
              cx + jx + Math.cos(spin) * spread,
              cy + jy + Math.sin(spin) * spread,
              marbleR * 0.9,
              cell.color
            );
            drawMarble(
              ctx,
              cx + jx - Math.cos(spin) * spread,
              cy + jy - Math.sin(spin) * spread,
              marbleR * 0.9,
              cell.color
            );
          } else {
            const spin = t * (isCritical ? 5.0 : 2.1) + r * 2 + c;
            const spread = marbleR * 0.8;
            const drawCount = Math.min(cell.count, 4);
            for (let i = 0; i < drawCount; i++) {
              const angle = spin + (Math.PI * 2 * i) / drawCount;
              drawMarble(
                ctx,
                cx + jx + Math.cos(angle) * spread,
                cy + jy + Math.sin(angle) * spread,
                marbleR * 0.84,
                cell.color
              );
            }
          }
        }
      }

      // Explosion wave flying marbles & drafting shockwaves
      if (activeWaveRef.current) {
        const progress = Math.min(
          1,
          (now - activeWaveRef.current.startTime) / WAVE_DURATION_MS
        );
        const ease = 1 - Math.pow(1 - progress, 3);

        for (const exp of activeWaveRef.current.wave.explosions) {
          const sx = (exp.col + 0.5) * cellW;
          const sy = (exp.row + 0.5) * cellH;
          const p = COLOR_PALETTE[exp.color];

          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, cellSize * (0.2 + ease * 0.55), 0, Math.PI * 2);
          ctx.strokeStyle = p.primary;
          ctx.globalAlpha = (1 - ease) * 0.85;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();

          for (const target of exp.targets) {
            const tx = (target.col + 0.5) * cellW;
            const ty = (target.row + 0.5) * cellH;
            const fx = sx + (tx - sx) * ease;
            const fy = sy + (ty - sy) * ease;
            drawMarble(ctx, fx, fy, marbleR * 0.88, exp.color);
          }
        }
      }

      // Physical ink sparks
      const alive: Spark[] = [];
      for (const sp of sparksRef.current) {
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.92;
        sp.vy *= 0.92;
        sp.alpha -= 0.04;
        if (sp.alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = sp.alpha;
          ctx.fillStyle = sp.color;
          ctx.fillRect(
            sp.x - sp.size * 0.5,
            sp.y - sp.size * 0.5,
            sp.size,
            sp.size
          );
          ctx.restore();
          alive.push(sp);
        }
      }
      sparksRef.current = alive;

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      clearBadgeTimer();
    };
  }, []);

  const getCellFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const col = Math.floor((x / rect.width) * state.cols);
    const row = Math.floor((y / rect.height) * state.rows);
    if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) {
      return null;
    }
    return { row, col };
  };

  const handleClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlock();
    if (isAnimatingRef.current) return;
    const cell = getCellFromPointer(e);
    if (!cell || !activeControlPlayerId) return;
    if (canPlaceOrb(state, activeControlPlayerId, cell.row, cell.col)) {
      onPlaceOrb(cell.row, cell.col);
    }
  };

  const activePlayer = state.players[state.currentTurnIndex];
  const accent = activePlayer
    ? COLOR_PALETTE[activePlayer.color].primary
    : "#E63E11";

  return (
    <div className="board-shell">
      <div
        className="board-bezel"
        style={{
          aspectRatio: `${state.cols} / ${state.rows}`,
        }}
      >
        <canvas
          ref={canvasRef}
          className="board-canvas"
          onPointerMove={(e) => {
            if (e.pointerType === "mouse") {
              hoverRef.current = getCellFromPointer(e);
            }
          }}
          onPointerLeave={() => {
            hoverRef.current = null;
          }}
          onPointerDown={handleClick}
        />
        {chainBadge >= 2 && (
          <div className="chain-readout" style={{ background: accent }}>
            CHAIN ×{String(chainBadge).padStart(2, "0")}
          </div>
        )}
      </div>
    </div>
  );
}
