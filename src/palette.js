/**
 * Cozy pastel palette inspired by the reference Cat Sudoku screenshot.
 * Supports up to 10 distinct, high-contrast yet soft color regions.
 */
(function (root) {
  'use strict';

  const REGION_COLORS = [
    { name: 'lavender',  bg: '#9B82D8', dark: '#7D62C2', soft: '#CFC1EE' },
    { name: 'apricot',   bg: '#ECA268', dark: '#D68244', soft: '#F5D2B5' },
    { name: 'mint',      bg: '#95CF9B', dark: '#6FB376', soft: '#CBE8CE' },
    { name: 'teal',      bg: '#5EAFA7', dark: '#419088', soft: '#B0DCD8' },
    { name: 'rose',      bg: '#DA83B2', dark: '#BE6092', soft: '#ECC2D9' },
    { name: 'cocoa',     bg: '#9E6F49', dark: '#7E5331', soft: '#CEB49E' },
    { name: 'sky',       bg: '#A2B8D8', dark: '#7D98C0', soft: '#D2DEEE' },
    { name: 'indigo',    bg: '#5572AC', dark: '#3D578E', soft: '#ACBADE' },
    { name: 'honey',     bg: '#DEC064', dark: '#C2A03E', soft: '#EFE0B2' },
    { name: 'blush',     bg: '#E8B1CC', dark: '#CF8CAE', soft: '#F4D8E6' },
  ];

  root.HyukPalette = {
    REGION_COLORS,
    getRegionColor(regionId) {
      return REGION_COLORS[regionId % REGION_COLORS.length];
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
