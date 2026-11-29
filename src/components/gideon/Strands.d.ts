import type { CSSProperties, FC } from "react";

export interface StrandsProps {
  colors?: string[];
  count?: number;
  speed?: number;
  amplitude?: number;
  waviness?: number;
  thickness?: number;
  glow?: number;
  taper?: number;
  spread?: number;
  hueShift?: number;
  intensity?: number;
  saturation?: number;
  opacity?: number;
  scale?: number;
  glass?: boolean;
  refraction?: number;
  dispersion?: number;
  glassSize?: number;
  rim?: number;
  energy?: number;
  listening?: boolean;
  level?: number;
  interactive?: boolean;
  clickPulse?: boolean;
  intro?: boolean;
  lightMode?: boolean;
  maxDevicePixelRatio?: number;
  /** Genesy: para a animação no último quadro. */
  paused?: boolean;
  /** Genesy: vidro transparente (sem corpo opaco nem sombra). */
  clear?: boolean;
  className?: string;
  style?: CSSProperties;
}

declare const Strands: FC<StrandsProps>;
export default Strands;
