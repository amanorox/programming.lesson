/**
 * 低学年向けカラー・大きめフォントテーマ
 */
import * as Blockly from 'blockly/core';

const style = (primary: string, secondary: string, tertiary: string, hat?: string) => ({
  colourPrimary: primary,
  colourSecondary: secondary,
  colourTertiary: tertiary,
  ...(hat ? { hat } : {}),
});

let theme: Blockly.Theme | null = null;

export function getRoboTheme(): Blockly.Theme {
  if (theme) return theme;
  theme = Blockly.Theme.defineTheme('roboblock', {
    name: 'roboblock',
    base: Blockly.Themes.Classic,
    blockStyles: {
      event_blocks: style('#FFBF00', '#FFD966', '#CC9900', 'cap'),
      motion_blocks: style('#FF6680', '#FF8FA3', '#E0475F'),
      control_blocks: style('#FFAB19', '#FFC25C', '#CF8B17'),
      sensor_blocks: style('#5CB1D6', '#8DCBE6', '#2E8EB8'),
    },
    categoryStyles: {
      event_category: { colour: '#FFBF00' },
      motion_category: { colour: '#FF6680' },
      control_category: { colour: '#FFAB19' },
      sensor_category: { colour: '#5CB1D6' },
    },
    componentStyles: {
      workspaceBackgroundColour: '#F8FAFC',
      toolboxBackgroundColour: '#FFFFFF',
      toolboxForegroundColour: '#334155',
      flyoutBackgroundColour: '#EEF2F7',
      flyoutForegroundColour: '#334155',
      flyoutOpacity: 0.97,
      scrollbarColour: '#CBD5E1',
      scrollbarOpacity: 0.8,
      insertionMarkerColour: '#000000',
      insertionMarkerOpacity: 0.25,
    },
    fontStyle: {
      family: '"Hiragino Maru Gothic ProN", "M PLUS Rounded 1c", "Noto Sans JP", system-ui, sans-serif',
      weight: 'bold',
      size: 14,
    },
    startHats: true,
  });
  return theme;
}
