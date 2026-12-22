import { describe, it, expect } from 'vitest';
import { createNdjsonParser, displayCode } from './streaming';

describe('createNdjsonParser', () => {
  it('줄 단위 JSON을 객체로 돌려준다', () => {
    const parse = createNdjsonParser();
    expect(parse('{"type":"delta","text":"a"}\n{"type":"done","code":"c"}\n')).toEqual([
      { type: 'delta', text: 'a' },
      { type: 'done', code: 'c' },
    ]);
  });

  it('줄 중간에서 잘린 청크는 다음 청크와 합친다', () => {
    const parse = createNdjsonParser();
    expect(parse('{"type":"del')).toEqual([]);
    expect(parse('ta","text":"a"}\n')).toEqual([{ type: 'delta', text: 'a' }]);
  });
});

describe('displayCode', () => {
  it('시작 코드펜스 줄을 숨긴다', () => {
    expect(displayCode('```jsx\nconst A = 1;')).toBe('const A = 1;');
  });

  it('아직 완성되지 않은 시작 코드펜스도 숨긴다', () => {
    expect(displayCode('``')).toBe('');
  });

  it('끝 코드펜스를 숨긴다', () => {
    expect(displayCode('const A = 1;\n```')).toBe('const A = 1;');
  });

  it('펜스가 없는 코드는 그대로 둔다', () => {
    expect(displayCode('const A = 1;\n')).toBe('const A = 1;\n');
  });
});

describe('displayCode 언어 태그', () => {
  it('js 태그가 붙은 시작 펜스도 숨긴다', () => {
    expect(displayCode('```js\nconst A = 1;')).toBe('const A = 1;');
  });
});
