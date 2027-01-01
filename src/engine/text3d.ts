import * as THREE from 'three';

type Pt = [number, number];

export interface GlyphExtraPart {
  outer: Pt[];
  holes?: Pt[][];
}

export interface GlyphSpec {
  advance: number;
  outer: Pt[];
  holes?: Pt[][];
  extras?: GlyphExtraPart[];
}

export function normalizeText3D(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .toUpperCase();
}

const DIGIT_ADVANCE = 0.68;

const GLYPH_SPECS: Record<string, GlyphSpec> = {
  '0': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.16, 0.0],
      [0.50, 0.0],
      [0.62, 0.13],
      [0.62, 0.87],
      [0.50, 1.0],
      [0.16, 1.0],
      [0.04, 0.87],
      [0.04, 0.13],
    ],
    holes: [
      [
        [0.24, 0.18],
        [0.42, 0.18],
        [0.45, 0.22],
        [0.45, 0.78],
        [0.42, 0.82],
        [0.24, 0.82],
        [0.21, 0.78],
        [0.21, 0.22],
      ],
    ],
  },
  '1': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.12, 0.0],
      [0.56, 0.0],
      [0.56, 0.17],
      [0.43, 0.17],
      [0.43, 1.0],
      [0.25, 1.0],
      [0.11, 0.83],
      [0.19, 0.69],
      [0.26, 0.75],
      [0.26, 0.17],
      [0.12, 0.17],
    ],
  },
  '2': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.05, 0.0],
      [0.62, 0.0],
      [0.62, 0.18],
      [0.29, 0.18],
      [0.57, 0.51],
      [0.62, 0.63],
      [0.62, 0.86],
      [0.50, 1.0],
      [0.17, 1.0],
      [0.05, 0.86],
      [0.05, 0.66],
      [0.22, 0.66],
      [0.22, 0.79],
      [0.27, 0.83],
      [0.40, 0.83],
      [0.45, 0.79],
      [0.45, 0.65],
      [0.40, 0.56],
      [0.05, 0.17],
    ],
  },
  '3': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.05, 0.14],
      [0.17, 0.0],
      [0.50, 0.0],
      [0.62, 0.14],
      [0.62, 0.40],
      [0.52, 0.50],
      [0.61, 0.60],
      [0.61, 0.86],
      [0.49, 1.0],
      [0.17, 1.0],
      [0.06, 0.86],
      [0.06, 0.68],
      [0.23, 0.68],
      [0.23, 0.80],
      [0.28, 0.83],
      [0.39, 0.83],
      [0.44, 0.79],
      [0.44, 0.63],
      [0.39, 0.58],
      [0.24, 0.58],
      [0.24, 0.42],
      [0.40, 0.42],
      [0.45, 0.37],
      [0.45, 0.21],
      [0.40, 0.17],
      [0.27, 0.17],
      [0.22, 0.22],
      [0.22, 0.33],
      [0.05, 0.33],
    ],
  },
  '4': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.38, 0.0],
      [0.55, 0.0],
      [0.55, 0.21],
      [0.63, 0.21],
      [0.63, 0.38],
      [0.55, 0.38],
      [0.55, 1.0],
      [0.34, 1.0],
      [0.04, 0.38],
      [0.04, 0.21],
      [0.38, 0.21],
    ],
    holes: [
      [
        [0.21, 0.38],
        [0.38, 0.38],
        [0.38, 0.73],
      ],
    ],
  },
  '5': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.05, 0.14],
      [0.17, 0.0],
      [0.49, 0.0],
      [0.62, 0.14],
      [0.62, 0.50],
      [0.50, 0.63],
      [0.22, 0.63],
      [0.22, 0.83],
      [0.59, 0.83],
      [0.59, 1.0],
      [0.07, 1.0],
      [0.07, 0.46],
      [0.40, 0.46],
      [0.45, 0.42],
      [0.45, 0.21],
      [0.40, 0.17],
      [0.26, 0.17],
      [0.21, 0.22],
      [0.21, 0.32],
      [0.05, 0.32],
    ],
  },
  '6': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.17, 0.0],
      [0.50, 0.0],
      [0.62, 0.13],
      [0.62, 0.46],
      [0.50, 0.58],
      [0.22, 0.58],
      [0.22, 0.78],
      [0.27, 0.83],
      [0.41, 0.83],
      [0.45, 0.79],
      [0.45, 0.72],
      [0.61, 0.72],
      [0.61, 0.86],
      [0.49, 1.0],
      [0.17, 1.0],
      [0.05, 0.86],
      [0.05, 0.13],
    ],
    holes: [
      [
        [0.22, 0.17],
        [0.45, 0.17],
        [0.45, 0.42],
        [0.22, 0.42],
      ],
    ],
  },
  '7': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.17, 0.0],
      [0.36, 0.0],
      [0.62, 0.83],
      [0.62, 1.0],
      [0.05, 1.0],
      [0.05, 0.82],
      [0.43, 0.82],
    ],
  },
  '8': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.17, 0.0],
      [0.50, 0.0],
      [0.62, 0.13],
      [0.62, 0.41],
      [0.53, 0.50],
      [0.61, 0.59],
      [0.61, 0.87],
      [0.49, 1.0],
      [0.17, 1.0],
      [0.05, 0.87],
      [0.05, 0.59],
      [0.13, 0.50],
      [0.05, 0.41],
      [0.05, 0.13],
    ],
    holes: [
      [
        [0.22, 0.17],
        [0.45, 0.17],
        [0.45, 0.41],
        [0.22, 0.41],
      ],
      [
        [0.22, 0.59],
        [0.44, 0.59],
        [0.44, 0.83],
        [0.22, 0.83],
      ],
    ],
  },
  '9': {
    advance: DIGIT_ADVANCE,
    outer: [
      [0.06, 0.14],
      [0.18, 0.0],
      [0.50, 0.0],
      [0.62, 0.14],
      [0.62, 0.87],
      [0.50, 1.0],
      [0.17, 1.0],
      [0.05, 0.87],
      [0.05, 0.54],
      [0.17, 0.42],
      [0.45, 0.42],
      [0.45, 0.22],
      [0.40, 0.17],
      [0.26, 0.17],
      [0.22, 0.21],
      [0.22, 0.28],
      [0.06, 0.28],
    ],
    holes: [
      [
        [0.22, 0.58],
        [0.45, 0.58],
        [0.45, 0.83],
        [0.22, 0.83],
      ],
    ],
  },
  '.': {
    advance: 0.28,
    outer: [
      [0.05, 0.0],
      [0.23, 0.0],
      [0.23, 0.19],
      [0.05, 0.19],
    ],
  },
  ',': {
    advance: 0.28,
    outer: [
      [0.05, 0.0],
      [0.19, 0.0],
      [0.24, 0.16],
      [0.24, 0.30],
      [0.07, 0.30],
      [0.07, 0.14],
    ],
  },
  '-': {
    advance: 0.46,
    outer: [
      [0.05, 0.41],
      [0.41, 0.41],
      [0.41, 0.58],
      [0.05, 0.58],
    ],
  },
  '+': {
    advance: 0.60,
    outer: [
      [0.22, 0.20],
      [0.38, 0.20],
      [0.38, 0.42],
      [0.56, 0.42],
      [0.56, 0.58],
      [0.38, 0.58],
      [0.38, 0.80],
      [0.22, 0.80],
      [0.22, 0.58],
      [0.04, 0.58],
      [0.04, 0.42],
      [0.22, 0.42],
    ],
  },
  '/': {
    advance: 0.48,
    outer: [
      [0.04, 0.0],
      [0.20, 0.0],
      [0.44, 1.0],
      [0.28, 1.0],
    ],
  },
  '$': {
    advance: 0.66,
    outer: [
      [0.27, 0.0],
      [0.39, 0.0],
      [0.39, 0.08],
      [0.50, 0.08],
      [0.61, 0.20],
      [0.61, 0.47],
      [0.50, 0.58],
      [0.22, 0.58],
      [0.22, 0.77],
      [0.45, 0.77],
      [0.45, 0.68],
      [0.60, 0.68],
      [0.60, 0.83],
      [0.49, 0.94],
      [0.39, 0.94],
      [0.39, 1.04],
      [0.27, 1.04],
      [0.27, 0.94],
      [0.16, 0.94],
      [0.05, 0.83],
      [0.05, 0.57],
      [0.16, 0.46],
      [0.44, 0.46],
      [0.44, 0.23],
      [0.21, 0.23],
      [0.21, 0.33],
      [0.05, 0.33],
      [0.05, 0.19],
      [0.16, 0.08],
      [0.27, 0.08],
    ],
  },
  '€': {
    advance: 0.66,
    outer: [
      [0.24, 0.0],
      [0.58, 0.0],
      [0.58, 0.18],
      [0.31, 0.18],
      [0.25, 0.24],
      [0.25, 0.33],
      [0.50, 0.33],
      [0.50, 0.45],
      [0.25, 0.45],
      [0.25, 0.55],
      [0.50, 0.55],
      [0.50, 0.67],
      [0.25, 0.67],
      [0.25, 0.76],
      [0.31, 0.82],
      [0.58, 0.82],
      [0.58, 1.0],
      [0.24, 1.0],
      [0.09, 0.85],
      [0.09, 0.67],
      [0.01, 0.67],
      [0.01, 0.55],
      [0.09, 0.55],
      [0.09, 0.45],
      [0.01, 0.45],
      [0.01, 0.33],
      [0.09, 0.33],
      [0.09, 0.15],
    ],
  },
  '£': {
    advance: 0.66,
    outer: [
      [0.05, 0.0],
      [0.61, 0.0],
      [0.61, 0.18],
      [0.30, 0.18],
      [0.30, 0.43],
      [0.49, 0.43],
      [0.49, 0.58],
      [0.30, 0.58],
      [0.30, 0.78],
      [0.35, 0.83],
      [0.41, 0.83],
      [0.45, 0.79],
      [0.45, 0.69],
      [0.61, 0.69],
      [0.61, 0.86],
      [0.49, 1.0],
      [0.25, 1.0],
      [0.14, 0.86],
      [0.14, 0.58],
      [0.04, 0.58],
      [0.04, 0.43],
      [0.14, 0.43],
      [0.14, 0.18],
      [0.05, 0.18],
    ],
  },
  '?': {
    advance: 0.62,
    outer: [
      [0.22, 0.0],
      [0.40, 0.0],
      [0.40, 0.18],
      [0.22, 0.18],
    ],
    extras: [
      {
        outer: [
          [0.22, 0.30],
          [0.39, 0.30],
          [0.39, 0.46],
          [0.57, 0.60],
          [0.57, 0.87],
          [0.45, 1.0],
          [0.17, 1.0],
          [0.05, 0.87],
          [0.05, 0.69],
          [0.22, 0.69],
          [0.22, 0.80],
          [0.27, 0.83],
          [0.36, 0.83],
          [0.40, 0.79],
          [0.40, 0.66],
          [0.22, 0.51],
        ],
      },
    ],
  },
  '%': {
    advance: 0.78,
    outer: [
      [0.12, 0.0],
      [0.28, 0.0],
      [0.66, 1.0],
      [0.50, 1.0],
    ],
  },
  '&': {
    advance: 0.72,
    outer: [
      [0.16, 0.0],
      [0.42, 0.0],
      [0.50, 0.07],
      [0.56, 0.0],
      [0.69, 0.0],
      [0.59, 0.17],
      [0.67, 0.35],
      [0.54, 0.42],
      [0.47, 0.28],
      [0.37, 0.45],
      [0.51, 0.60],
      [0.55, 0.72],
      [0.55, 0.87],
      [0.44, 1.0],
      [0.20, 1.0],
      [0.09, 0.87],
      [0.09, 0.69],
      [0.17, 0.56],
      [0.04, 0.43],
      [0.04, 0.14],
    ],
    holes: [
      [
        [0.24, 0.64],
        [0.39, 0.64],
        [0.39, 0.84],
        [0.24, 0.84],
      ],
      [
        [0.19, 0.16],
        [0.35, 0.16],
        [0.39, 0.23],
        [0.26, 0.40],
        [0.19, 0.35],
      ],
    ],
  },
  "'": {
    advance: 0.24,
    outer: [
      [0.07, 0.64],
      [0.18, 0.64],
      [0.20, 1.0],
      [0.04, 1.0],
    ],
  },
  '!': {
    advance: 0.28,
    outer: [
      [0.06, 0.0],
      [0.22, 0.0],
      [0.22, 0.18],
      [0.06, 0.18],
    ],
    extras: [
      {
        outer: [
          [0.06, 0.30],
          [0.22, 0.30],
          [0.24, 1.0],
          [0.04, 1.0],
        ],
      },
    ],
  },
  ':': {
    advance: 0.28,
    outer: [
      [0.06, 0.04],
      [0.22, 0.04],
      [0.22, 0.22],
      [0.06, 0.22],
    ],
    extras: [
      {
        outer: [
          [0.06, 0.52],
          [0.22, 0.52],
          [0.22, 0.70],
          [0.06, 0.70],
        ],
      },
    ],
  },
  '(': {
    advance: 0.36,
    outer: [
      [0.20, 0.0],
      [0.32, 0.0],
      [0.20, 0.30],
      [0.20, 0.70],
      [0.32, 1.0],
      [0.20, 1.0],
      [0.05, 0.68],
      [0.05, 0.32],
    ],
  },
  ')': {
    advance: 0.36,
    outer: [
      [0.04, 0.0],
      [0.16, 0.0],
      [0.31, 0.32],
      [0.31, 0.68],
      [0.16, 1.0],
      [0.04, 1.0],
      [0.16, 0.70],
      [0.16, 0.30],
    ],
  },
  '#': {
    advance: 0.74,
    outer: [
      [0.124, 0.04],
      [0.254, 0.04],
      [0.277, 0.27],
      [0.397, 0.27],
      [0.374, 0.04],
      [0.504, 0.04],
      [0.527, 0.27],
      [0.647, 0.27],
      [0.661, 0.41],
      [0.541, 0.41],
      [0.559, 0.59],
      [0.679, 0.59],
      [0.693, 0.73],
      [0.573, 0.73],
      [0.596, 0.96],
      [0.466, 0.96],
      [0.443, 0.73],
      [0.323, 0.73],
      [0.346, 0.96],
      [0.216, 0.96],
      [0.193, 0.73],
      [0.073, 0.73],
      [0.059, 0.59],
      [0.179, 0.59],
      [0.161, 0.41],
      [0.041, 0.41],
      [0.027, 0.27],
      [0.147, 0.27],
    ],
    holes: [
      [
        [0.291, 0.41],
        [0.411, 0.41],
        [0.429, 0.59],
        [0.309, 0.59],
      ],
    ],
  },
  A: {
    advance: 0.68,
    outer: [
      [0.02, 0.0],
      [0.20, 0.0],
      [0.24, 0.20],
      [0.44, 0.20],
      [0.48, 0.0],
      [0.66, 0.0],
      [0.44, 1.0],
      [0.24, 1.0],
    ],
    holes: [
      [
        [0.27, 0.37],
        [0.41, 0.37],
        [0.34, 0.76],
      ],
    ],
  },
  B: {
    advance: 0.66,
    outer: [
      [0.05, 0.0],
      [0.49, 0.0],
      [0.61, 0.12],
      [0.61, 0.42],
      [0.52, 0.51],
      [0.59, 0.59],
      [0.59, 0.88],
      [0.47, 1.0],
      [0.05, 1.0],
    ],
    holes: [
      [
        [0.22, 0.17],
        [0.44, 0.17],
        [0.44, 0.42],
        [0.22, 0.42],
      ],
      [
        [0.22, 0.59],
        [0.42, 0.59],
        [0.42, 0.83],
        [0.22, 0.83],
      ],
    ],
  },
  C: {
    advance: 0.66,
    outer: [
      [0.17, 0.0],
      [0.50, 0.0],
      [0.61, 0.13],
      [0.61, 0.32],
      [0.44, 0.32],
      [0.44, 0.18],
      [0.22, 0.18],
      [0.22, 0.82],
      [0.44, 0.82],
      [0.44, 0.68],
      [0.61, 0.68],
      [0.61, 0.87],
      [0.50, 1.0],
      [0.17, 1.0],
      [0.05, 0.87],
      [0.05, 0.13],
    ],
  },
  D: {
    advance: 0.66,
    outer: [
      [0.05, 0.0],
      [0.46, 0.0],
      [0.61, 0.16],
      [0.61, 0.84],
      [0.46, 1.0],
      [0.05, 1.0],
    ],
    holes: [
      [
        [0.22, 0.18],
        [0.41, 0.18],
        [0.44, 0.23],
        [0.44, 0.77],
        [0.41, 0.82],
        [0.22, 0.82],
      ],
    ],
  },
  E: {
    advance: 0.60,
    outer: [
      [0.05, 0.0],
      [0.56, 0.0],
      [0.56, 0.18],
      [0.22, 0.18],
      [0.22, 0.42],
      [0.51, 0.42],
      [0.51, 0.59],
      [0.22, 0.59],
      [0.22, 0.82],
      [0.56, 0.82],
      [0.56, 1.0],
      [0.05, 1.0],
    ],
  },
  F: {
    advance: 0.58,
    outer: [
      [0.05, 0.0],
      [0.22, 0.0],
      [0.22, 0.41],
      [0.50, 0.41],
      [0.50, 0.58],
      [0.22, 0.58],
      [0.22, 0.82],
      [0.55, 0.82],
      [0.55, 1.0],
      [0.05, 1.0],
    ],
  },
  G: {
    advance: 0.68,
    outer: [
      [0.17, 0.0],
      [0.52, 0.0],
      [0.63, 0.12],
      [0.63, 0.55],
      [0.34, 0.55],
      [0.34, 0.39],
      [0.46, 0.39],
      [0.46, 0.18],
      [0.22, 0.18],
      [0.22, 0.82],
      [0.46, 0.82],
      [0.46, 0.70],
      [0.62, 0.70],
      [0.62, 0.87],
      [0.50, 1.0],
      [0.17, 1.0],
      [0.05, 0.87],
      [0.05, 0.13],
    ],
  },
  H: {
    advance: 0.68,
    outer: [
      [0.05, 0.0],
      [0.23, 0.0],
      [0.23, 0.41],
      [0.45, 0.41],
      [0.45, 0.0],
      [0.63, 0.0],
      [0.63, 1.0],
      [0.45, 1.0],
      [0.45, 0.59],
      [0.23, 0.59],
      [0.23, 1.0],
      [0.05, 1.0],
    ],
  },
  I: {
    advance: 0.32,
    outer: [
      [0.07, 0.0],
      [0.25, 0.0],
      [0.25, 1.0],
      [0.07, 1.0],
    ],
  },
  J: {
    advance: 0.56,
    outer: [
      [0.13, 0.0],
      [0.40, 0.0],
      [0.51, 0.13],
      [0.51, 1.0],
      [0.34, 1.0],
      [0.34, 0.18],
      [0.21, 0.18],
      [0.21, 0.32],
      [0.04, 0.32],
      [0.04, 0.13],
    ],
  },
  K: {
    advance: 0.66,
    outer: [
      [0.05, 0.0],
      [0.23, 0.0],
      [0.23, 0.39],
      [0.44, 0.0],
      [0.64, 0.0],
      [0.38, 0.50],
      [0.63, 1.0],
      [0.43, 1.0],
      [0.23, 0.61],
      [0.23, 1.0],
      [0.05, 1.0],
    ],
  },
  L: {
    advance: 0.56,
    outer: [
      [0.05, 0.0],
      [0.53, 0.0],
      [0.53, 0.18],
      [0.23, 0.18],
      [0.23, 1.0],
      [0.05, 1.0],
    ],
  },
  M: {
    advance: 0.80,
    outer: [
      [0.05, 0.0],
      [0.22, 0.0],
      [0.22, 0.64],
      [0.34, 0.24],
      [0.46, 0.24],
      [0.58, 0.64],
      [0.58, 0.0],
      [0.75, 0.0],
      [0.75, 1.0],
      [0.55, 1.0],
      [0.40, 0.50],
      [0.25, 1.0],
      [0.05, 1.0],
    ],
  },
  N: {
    advance: 0.68,
    outer: [
      [0.05, 0.0],
      [0.22, 0.0],
      [0.22, 0.66],
      [0.46, 0.0],
      [0.63, 0.0],
      [0.63, 1.0],
      [0.46, 1.0],
      [0.46, 0.34],
      [0.22, 1.0],
      [0.05, 1.0],
    ],
  },
  O: {
    advance: 0.70,
    outer: [
      [0.18, 0.0],
      [0.52, 0.0],
      [0.65, 0.14],
      [0.65, 0.86],
      [0.52, 1.0],
      [0.18, 1.0],
      [0.05, 0.86],
      [0.05, 0.14],
    ],
    holes: [
      [
        [0.24, 0.18],
        [0.46, 0.18],
        [0.48, 0.22],
        [0.48, 0.78],
        [0.46, 0.82],
        [0.24, 0.82],
        [0.22, 0.78],
        [0.22, 0.22],
      ],
    ],
  },
  P: {
    advance: 0.64,
    outer: [
      [0.05, 0.0],
      [0.23, 0.0],
      [0.23, 0.39],
      [0.48, 0.39],
      [0.60, 0.51],
      [0.60, 0.88],
      [0.48, 1.0],
      [0.05, 1.0],
    ],
    holes: [
      [
        [0.23, 0.56],
        [0.43, 0.56],
        [0.43, 0.82],
        [0.23, 0.82],
      ],
    ],
  },
  Q: {
    advance: 0.70,
    outer: [
      [0.18, 0.0],
      [0.54, 0.0],
      [0.64, -0.09],
      [0.70, 0.01],
      [0.63, 0.10],
      [0.65, 0.16],
      [0.65, 0.86],
      [0.52, 1.0],
      [0.18, 1.0],
      [0.05, 0.86],
      [0.05, 0.14],
    ],
    holes: [
      [
        [0.24, 0.18],
        [0.46, 0.18],
        [0.48, 0.22],
        [0.48, 0.78],
        [0.46, 0.82],
        [0.24, 0.82],
        [0.22, 0.78],
        [0.22, 0.22],
      ],
    ],
  },
  R: {
    advance: 0.66,
    outer: [
      [0.05, 0.0],
      [0.23, 0.0],
      [0.23, 0.39],
      [0.34, 0.39],
      [0.46, 0.0],
      [0.65, 0.0],
      [0.51, 0.43],
      [0.60, 0.53],
      [0.60, 0.88],
      [0.48, 1.0],
      [0.05, 1.0],
    ],
    holes: [
      [
        [0.23, 0.56],
        [0.43, 0.56],
        [0.43, 0.82],
        [0.23, 0.82],
      ],
    ],
  },
  S: {
    advance: 0.64,
    outer: [
      [0.05, 0.13],
      [0.17, 0.0],
      [0.48, 0.0],
      [0.60, 0.13],
      [0.60, 0.45],
      [0.48, 0.57],
      [0.22, 0.57],
      [0.22, 0.82],
      [0.43, 0.82],
      [0.43, 0.71],
      [0.59, 0.71],
      [0.59, 0.87],
      [0.47, 1.0],
      [0.17, 1.0],
      [0.05, 0.87],
      [0.05, 0.55],
      [0.17, 0.43],
      [0.43, 0.43],
      [0.43, 0.18],
      [0.21, 0.18],
      [0.21, 0.30],
      [0.05, 0.30],
    ],
  },
  T: {
    advance: 0.64,
    outer: [
      [0.23, 0.0],
      [0.41, 0.0],
      [0.41, 0.82],
      [0.60, 0.82],
      [0.60, 1.0],
      [0.04, 1.0],
      [0.04, 0.82],
      [0.23, 0.82],
    ],
  },
  U: {
    advance: 0.68,
    outer: [
      [0.17, 0.0],
      [0.51, 0.0],
      [0.63, 0.13],
      [0.63, 1.0],
      [0.45, 1.0],
      [0.45, 0.18],
      [0.23, 0.18],
      [0.23, 1.0],
      [0.05, 1.0],
      [0.05, 0.13],
    ],
  },
  V: {
    advance: 0.68,
    outer: [
      [0.25, 0.0],
      [0.43, 0.0],
      [0.65, 1.0],
      [0.47, 1.0],
      [0.34, 0.28],
      [0.21, 1.0],
      [0.03, 1.0],
    ],
  },
  W: {
    advance: 0.88,
    outer: [
      [0.16, 0.0],
      [0.32, 0.0],
      [0.44, 0.56],
      [0.56, 0.0],
      [0.72, 0.0],
      [0.85, 1.0],
      [0.68, 1.0],
      [0.60, 0.36],
      [0.49, 0.85],
      [0.39, 0.85],
      [0.28, 0.36],
      [0.20, 1.0],
      [0.03, 1.0],
    ],
  },
  X: {
    advance: 0.66,
    outer: [
      [0.03, 0.0],
      [0.22, 0.0],
      [0.33, 0.33],
      [0.44, 0.0],
      [0.63, 0.0],
      [0.43, 0.50],
      [0.62, 1.0],
      [0.43, 1.0],
      [0.33, 0.67],
      [0.23, 1.0],
      [0.04, 1.0],
      [0.23, 0.50],
    ],
  },
  Y: {
    advance: 0.66,
    outer: [
      [0.24, 0.0],
      [0.42, 0.0],
      [0.42, 0.42],
      [0.63, 1.0],
      [0.44, 1.0],
      [0.33, 0.62],
      [0.22, 1.0],
      [0.03, 1.0],
      [0.24, 0.42],
    ],
  },
  Z: {
    advance: 0.64,
    outer: [
      [0.04, 0.0],
      [0.60, 0.0],
      [0.60, 0.18],
      [0.27, 0.18],
      [0.60, 0.83],
      [0.60, 1.0],
      [0.05, 1.0],
      [0.05, 0.82],
      [0.37, 0.82],
      [0.04, 0.17],
    ],
  },
};

export interface Text3DCharPlacement {
  char: string;
  offsetX: number;
  advance: number;
}

export function getGlyphAdvance(ch: string): number {
  const upper = normalizeText3D(ch);
  if (upper === ' ') return 0.3;
  return GLYPH_SPECS[upper]?.advance ?? 0;
}

export function layoutText3DChars(
  text: string,
  tracking = 0.055
): { chars: Text3DCharPlacement[]; totalWidth: number } {
  const list = Array.from(normalizeText3D(text)).filter(
    (ch) => ch === ' ' || Boolean(GLYPH_SPECS[ch])
  );
  const advances = list.map((ch) => getGlyphAdvance(ch));
  const totalWidth =
    advances.reduce((acc, a) => acc + a, 0) + Math.max(0, list.length - 1) * tracking;

  let cursorX = -totalWidth * 0.5;
  const chars: Text3DCharPlacement[] = [];
  for (let i = 0; i < list.length; i++) {
    chars.push({
      char: list[i],
      offsetX: cursorX,
      advance: advances[i],
    });
    cursorX += advances[i] + tracking;
  }
  return { chars, totalWidth };
}

export function measureText3DWidth(text: string, tracking = 0.055): number {
  return layoutText3DChars(text, tracking).totalWidth;
}

export function hasAllText3DGlyphs(text: string): boolean {
  const normalized = normalizeText3D(text).trim();
  if (!normalized) return true;
  for (const ch of Array.from(normalized)) {
    if (ch === ' ') continue;
    if (!GLYPH_SPECS[ch]) return false;
  }
  return true;
}

export interface Text3DGlyphCache {
  getGeometry: (ch: string) => THREE.BufferGeometry | null;
  dispose: () => void;
}

function buildShapeFromContour(outer: Pt[], holes?: Pt[][]): THREE.Shape {
  const shape = new THREE.Shape();
  outer.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  if (holes) {
    for (const holePts of holes) {
      const path = new THREE.Path();
      holePts.forEach(([x, y], idx) => {
        if (idx === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      });
      path.closePath();
      shape.holes.push(path);
    }
  }
  return shape;
}

export function createText3DGlyphCache(
  depth = 0.24,
  bevelThickness = 0.028,
  bevelSize = 0.022,
  bevelSegments = 1
): Text3DGlyphCache {
  const map = new Map<string, THREE.BufferGeometry>();

  const buildGeometry = (ch: string): THREE.BufferGeometry | null => {
    const upper = normalizeText3D(ch);
    if (upper === ' ') return null;
    const spec = GLYPH_SPECS[upper];
    if (!spec) return null;

    const shapes: THREE.Shape[] = [buildShapeFromContour(spec.outer, spec.holes)];
    if (spec.extras) {
      for (const extra of spec.extras) {
        shapes.push(buildShapeFromContour(extra.outer, extra.holes));
      }
    }

    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth,
      bevelEnabled: true,
      bevelThickness,
      bevelSize,
      bevelSegments,
      curveSegments: 1,
    });
    // Center extrusion slightly around z = 0 so 3D text sits squarely atop its rooftop plinth
    geo.translate(0, 0, -depth * 0.5);
    return geo;
  };

  for (const key of Object.keys(GLYPH_SPECS)) {
    const g = buildGeometry(key);
    if (g) map.set(key, g);
  }

  return {
    getGeometry: (ch: string) => {
      const upper = normalizeText3D(ch);
      if (upper === ' ') return null;
      return map.get(upper) ?? null;
    },
    dispose: () => {
      for (const g of map.values()) {
        g.dispose();
      }
      map.clear();
    },
  };
}

export interface RankTrendLayout {
  hasTrend: boolean;
  actualRankScale: number;
  renderedRankW: number;
  rankOffsetX: number;
  triCenterX: number;
  triWidth: number;
  triHeight: number;
}

export const RANK_TREND_TRI_WIDTH = 0.54;
export const RANK_TREND_TRI_HEIGHT = 0.5;
export const RANK_TREND_TRI_GAP = 0.16;

export function computeRankTrendLayout(
  rankText: string,
  rankH: number,
  rankMaxW: number,
  trend?: 'up' | 'down' | 'flat',
  tracking = 0.055
): RankTrendLayout {
  const rankRawW = measureText3DWidth(rankText, tracking);
  const hasTrend = trend === 'up' || trend === 'down';
  if (!hasTrend) {
    const actualRankScale = Math.min(rankH, rankMaxW / Math.max(0.01, rankRawW));
    return {
      hasTrend: false,
      actualRankScale,
      renderedRankW: rankRawW * actualRankScale,
      rankOffsetX: 0,
      triCenterX: 0,
      triWidth: 0,
      triHeight: 0,
    };
  }
  const extraRawW = RANK_TREND_TRI_GAP + RANK_TREND_TRI_WIDTH;
  const totalRawW = rankRawW + extraRawW;
  const actualRankScale = Math.min(rankH, rankMaxW / Math.max(0.01, totalRawW));
  const renderedRankW = rankRawW * actualRankScale;
  const triWidth = RANK_TREND_TRI_WIDTH * actualRankScale;
  const triHeight = RANK_TREND_TRI_HEIGHT * actualRankScale;
  return {
    hasTrend: true,
    actualRankScale,
    renderedRankW,
    rankOffsetX: -extraRawW * 0.5 * actualRankScale,
    triCenterX: (rankRawW + RANK_TREND_TRI_GAP) * 0.5 * actualRankScale,
    triWidth,
    triHeight,
  };
}

export function createRankTrendTriangleGeometry(
  direction: 'up' | 'down',
  depth = 0.28,
  bevelThickness = 0.036,
  bevelSize = 0.028,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const hw = RANK_TREND_TRI_WIDTH * 0.5;
  const hh = RANK_TREND_TRI_HEIGHT * 0.5;
  const shape = new THREE.Shape();
  if (direction === 'up') {
    shape.moveTo(0, hh);
    shape.lineTo(-hw, -hh);
    shape.lineTo(hw, -hh);
  } else {
    shape.moveTo(-hw, hh);
    shape.lineTo(hw, hh);
    shape.lineTo(0, -hh);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

export interface Text3DLineController {
  group: THREE.Group;
  setText: (text: string, maxWidth: number, tracking?: number) => void;
}

/**
 * Creates a reusable pool of 3D extruded glyph meshes so animated numeric count-ups
 * incur zero geometry allocation or garbage collection during playback or MP4 export.
 */
export function createPooledText3DLine(
  cache: Text3DGlyphCache,
  materials: [THREE.Material, THREE.Material],
  maxChars = 14,
  baseScale = 0.88,
  outline?: {
    cache: Text3DGlyphCache;
    material: THREE.Material;
    zOffset?: number;
    verticalCenter?: boolean;
  },
  verticalCenter?: boolean
): Text3DLineController {
  const group = new THREE.Group();
  const placeholderGeo = cache.getGeometry('0') ?? undefined;
  const slots: THREE.Mesh[] = [];
  const outlineSlots: THREE.Mesh[] = [];
  const outlineZ = outline?.zOffset ?? -0.028;
  const charY = (verticalCenter ?? outline?.verticalCenter) ? -0.5 : 0;

  for (let i = 0; i < maxChars; i++) {
    const m = new THREE.Mesh(placeholderGeo, materials);
    m.castShadow = true;
    m.receiveShadow = true;
    m.visible = false;
    group.add(m);
    slots.push(m);

    if (outline) {
      const om = new THREE.Mesh(outline.cache.getGeometry('0') ?? undefined, outline.material);
      om.castShadow = false;
      om.receiveShadow = false;
      om.visible = false;
      group.add(om);
      outlineSlots.push(om);
    }
  }

  let prevText = '';
  let prevMaxW = -1;

  const setText = (text: string, maxWidth: number, tracking = 0.055) => {
    if (text === prevText && Math.abs(maxWidth - prevMaxW) < 1e-4) return;
    prevText = text;
    prevMaxW = maxWidth;

    const { chars, totalWidth } = layoutText3DChars(text, tracking);
    const fit = Math.min(baseScale, maxWidth / Math.max(0.01, totalWidth));
    group.scale.setScalar(fit);

    for (let i = 0; i < slots.length; i++) {
      const mesh = slots[i];
      const outlineMesh = outlineSlots[i];
      if (i >= chars.length) {
        mesh.visible = false;
        if (outlineMesh) outlineMesh.visible = false;
        continue;
      }
      const item = chars[i];
      const geo = cache.getGeometry(item.char);
      if (!geo) {
        mesh.visible = false;
        if (outlineMesh) outlineMesh.visible = false;
        continue;
      }
      mesh.geometry = geo;
      mesh.position.set(item.offsetX, charY, 0);
      mesh.visible = true;

      if (outline && outlineMesh) {
        const oGeo = outline.cache.getGeometry(item.char);
        if (oGeo) {
          outlineMesh.geometry = oGeo;
          outlineMesh.position.set(item.offsetX, charY, outlineZ);
          outlineMesh.visible = true;
        } else {
          outlineMesh.visible = false;
        }
      }
    }
  };

  return { group, setText };
}
