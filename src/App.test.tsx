import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/config') return { ok: true, json: async () => ({ envKeys: { anthropic: false, google: false } }) };
      return streamResponse([{ type: 'done', code: 'render(<div>ok</div>)' }]);
    }),
  );
});

function streamResponse(lines: object[]) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      controller.close();
    },
  });
  return { ok: true, body } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App 상태 저장', () => {
  it('저장된 Provider와 해당 Provider의 API 키를 복원한다', () => {
    localStorage.setItem('rcg:provider', JSON.stringify('anthropic'));
    localStorage.setItem('rcg:apiKeys', JSON.stringify({ anthropic: 'sk-ant-saved', google: 'AIza-other' }));

    render(<App />);

    expect(screen.getByLabelText('Provider')).toHaveValue('anthropic');
    expect(screen.getByLabelText('API Key')).toHaveValue('sk-ant-saved');
  });

  it('Provider를 바꾸면 선택과 함께 저장되고, 키는 Provider별로 따로 보관된다', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText('API Key'), 'AIza-google');
    await user.selectOptions(screen.getByLabelText('Provider'), 'anthropic');
    expect(screen.getByLabelText('API Key')).toHaveValue('');
    await user.type(screen.getByLabelText('API Key'), 'sk-ant-new');

    expect(JSON.parse(localStorage.getItem('rcg:provider')!)).toBe('anthropic');
    expect(JSON.parse(localStorage.getItem('rcg:apiKeys')!)).toEqual({
      anthropic: 'sk-ant-new',
      google: 'AIza-google',
    });

    await user.selectOptions(screen.getByLabelText('Provider'), 'google');
    expect(screen.getByLabelText('API Key')).toHaveValue('AIza-google');
  });

  it('생성한 프롬프트를 히스토리에 저장하고 새로고침 후 최근 입력으로 보여준다', async () => {
    const user = userEvent.setup();
    localStorage.setItem('rcg:apiKeys', JSON.stringify({ anthropic: '', google: 'AIza-key' }));
    const { unmount } = render(<App />);

    await user.type(screen.getByRole('textbox', { name: '만들고 싶은 컴포넌트 설명' }), '프로필 카드');
    await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
    await screen.findByText('프로필 카드', { selector: '.win-title' });

    expect(JSON.parse(localStorage.getItem('rcg:promptHistory')!)).toEqual(['프로필 카드']);

    unmount();
    render(<App />);
    expect(screen.getByRole('button', { name: '프로필 카드' })).toBeInTheDocument();
    expect(screen.getByText('프로필 카드', { selector: '.win-title' })).toBeInTheDocument();
  });
});

describe('App 스트리밍 UX', () => {
  async function startGeneration(controllerRef: { current?: ReadableStreamDefaultController<Uint8Array> }) {
    const body = new ReadableStream<Uint8Array>({
      start: (c) => {
        controllerRef.current = c;
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/config') return { ok: true, json: async () => ({ envKeys: { anthropic: false, google: false } }) };
        return { ok: true, body } as unknown as Response;
      }),
    );
    const user = userEvent.setup();
    localStorage.setItem('rcg:apiKeys', JSON.stringify({ anthropic: '', google: 'AIza-key' }));
    render(<App />);
    await user.type(screen.getByRole('textbox', { name: '만들고 싶은 컴포넌트 설명' }), '카운터');
    await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
  }

  it('생성 중에는 코드 탭이 활성화되고 LLM이 내보낸 코드가 실시간으로 보인다', async () => {
    const ref: { current?: ReadableStreamDefaultController<Uint8Array> } = {};
    await startGeneration(ref);

    ref.current!.enqueue(new TextEncoder().encode('{"type":"delta","text":"const Counter = () => null;"}\n'));

    expect(await screen.findByText('const Counter = () => null;')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '코드', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '미리보기', pressed: false })).toBeDisabled();
  });

  it('생성이 완료되면 미리보기 탭으로 전환된다', async () => {
    const ref: { current?: ReadableStreamDefaultController<Uint8Array> } = {};
    await startGeneration(ref);

    ref.current!.enqueue(new TextEncoder().encode('{"type":"delta","text":"const Counter = () => null;"}\n'));
    ref.current!.enqueue(new TextEncoder().encode('{"type":"done","code":"const Counter = () => null;\\nrender(<Counter />);"}\n'));
    ref.current!.close();

    expect(await screen.findByRole('button', { name: '미리보기', pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '코드', pressed: false })).toBeInTheDocument();
  });
});
