import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PromptInput } from './PromptInput';

describe('PromptInput', () => {
  it('프롬프트가 비어 있으면 생성 버튼이 비활성이다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();
  });

  it('입력하면 버튼이 활성화되고 클릭 시 입력값으로 onGenerate가 호출된다', async () => {
    const onGenerate = vi.fn();
    const user = userEvent.setup();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);

    await user.type(screen.getByRole('textbox'), '프로필 카드');
    const submit = screen.getByRole('button', { name: '컴포넌트 생성' });
    expect(submit).toBeEnabled();

    await user.click(submit);
    expect(onGenerate).toHaveBeenCalledWith('프로필 카드');
  });

  it('로딩 중에는 생성 버튼이 비활성이고 "생성 중..." 을 보여준다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={true} />);
    expect(screen.getByRole('button', { name: '생성 중...' })).toBeDisabled();
  });

  it('입력한 글자 수를 최대 길이와 함께 보여준다', async () => {
    const user = userEvent.setup();
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);

    expect(screen.getByText('0 / 500')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox'), '프로필 카드');
    expect(screen.getByText('6 / 500')).toBeInTheDocument();
  });

  it('500자를 넘으면 오류를 알리고 생성 버튼이 비활성이며 onGenerate를 호출하지 않는다', () => {
    const onGenerate = vi.fn();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);

    const textbox = screen.getByRole('textbox');
    fireEvent.change(textbox, { target: { value: '가'.repeat(501) } });

    expect(screen.getByRole('alert')).toHaveTextContent('프롬프트는 500자까지 입력할 수 있어요. 현재 501자입니다.');
    expect(textbox).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();

    fireEvent.keyDown(textbox, { key: 'Enter', ctrlKey: true });
    expect(onGenerate).not.toHaveBeenCalled();
  });

  it('정확히 500자는 오류 없이 생성할 수 있다', () => {
    const onGenerate = vi.fn();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: '가'.repeat(500) } });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeEnabled();
  });

  it('최근 입력 목록이 있으면 버튼으로 보여주고 누르면 입력창에 채운다', async () => {
    const user = userEvent.setup();
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} history={['프로필 카드', '검색 바']} />);

    await user.click(screen.getByRole('button', { name: '검색 바' }));
    expect(screen.getByRole('textbox')).toHaveValue('검색 바');
  });

  it('최근 입력이 없으면 해당 영역을 그리지 않는다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    expect(screen.queryByText('최근 입력')).not.toBeInTheDocument();
  });
});
