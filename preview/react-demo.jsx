/**
 * React 版演示：和左边结构完全对应，用组件写。
 *
 * 这才是验证「单一源」的关键 —— 两边视觉应当逐像素一致，
 * 因为它们读的是同一份 @lens/core 的 CSS 和同一个 WebGL 渲染器。
 *
 * 样式由本文件显式引入（`@lens/react` 不携带 CSS 副作用 import）。
 * 下面两行和 css-demo.js 引的是同一份文件，两边不会各自维护一套。
 */
import '@lens/core/tokens.css';
import '@lens/core/components.css';
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {
  LensStage,
  LensButton,
  LensSwitch,
  LensChoices,
  LensSlider,
  LensStepper,
} from '@lens/react';

const log = document.getElementById('log');

function Demo() {
  const [focus, setFocus] = useState(false);
  const [scene, setScene] = useState('day');
  const [brightness, setBrightness] = useState(70);
  const [minutes, setMinutes] = useState(25);

  const note = (label) => (value) => {
    log.textContent = `[react] ${label} → ${JSON.stringify(value)}\n` + log.textContent;
  };

  return (
    <LensStage minHeight={380} scene="aurora">
      <div style={{display: 'grid', gap: 18, justifyItems: 'start'}}>
        <LensButton onPress={() => note('onPress')('保存')}>保存</LensButton>

        <LensSwitch
          label="专注模式"
          checked={focus}
          onChange={(v) => {
            setFocus(v);
            note('switch')(v);
          }}
        />

        <LensChoices
          label="场景"
          value={scene}
          selectionColor="green"
          onChange={(v) => {
            setScene(v);
            note('choices')(v);
          }}
          options={[
            {value: 'day', label: '白天'},
            {value: 'night', label: '夜晚'},
            {value: 'dawn', label: '清晨'},
          ]}
        />

        <LensSlider
          label="亮度"
          min={0}
          max={100}
          step={1}
          value={brightness}
          onChange={(v) => {
            setBrightness(v);
            note('slider')(v);
          }}
        />

        <LensStepper
          label="时长"
          min={5}
          max={60}
          step={5}
          unit="min"
          value={minutes}
          onChange={(v) => {
            setMinutes(v);
            note('stepper')(v);
          }}
        />
      </div>
    </LensStage>
  );
}

createRoot(document.getElementById('react-root')).render(<Demo />);
