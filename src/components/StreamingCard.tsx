import { useEffect, useRef } from 'react';
import { Window } from './Window';
import { displayCode } from '../utils/streaming';

interface StreamingCardProps {
  prompt: string;
  /** LLM이 지금까지 내보낸 원문 코드 */
  code: string;
}

/** 생성 중인 컴포넌트를 코드 탭으로 보여준다. 완료되면 ComponentCard(미리보기 탭)로 대체된다. */
export function StreamingCard({ prompt, code }: StreamingCardProps) {
  const blockRef = useRef<HTMLPreElement>(null);
  const shown = displayCode(code);

  useEffect(() => {
    const block = blockRef.current;
    if (block) block.scrollTop = block.scrollHeight;
  }, [shown]);

  return (
    <Window className="component-card streaming-card" title={prompt} meta="생성 중">
      <div className="card-toolbar">
        <div className="card-tabs">
          <button className="tab" aria-pressed={false} disabled>
            미리보기
          </button>
          <button className="tab tab--active" aria-pressed={true}>
            코드
          </button>
        </div>
      </div>
      <div className="card-content">
        <p className="sr-only" role="status">
          코드를 생성하고 있습니다
        </p>
        <pre className="code-block code-block--streaming" ref={blockRef}>
          <code>{shown}</code>
          <span className="stream-caret" aria-hidden="true" />
        </pre>
        <div className="meter streaming-meter" aria-hidden="true">
          <div className="meter-fill" />
        </div>
      </div>
    </Window>
  );
}
