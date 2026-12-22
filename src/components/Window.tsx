import { useId } from 'react';
import type { ReactNode } from 'react';

interface WindowProps {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  /** 지정하면 제목 표시줄 왼쪽의 닫기 상자가 동작하는 버튼이 된다. */
  onClose?: () => void;
  closeLabel?: string;
  /** 제목 표시줄 오른쪽에 붙는 보조 텍스트 */
  meta?: ReactNode;
}

export function Window({ title, children, className = '', onClose, closeLabel = '닫기', meta }: WindowProps) {
  const titleId = useId();

  return (
    <section className={`win ${className}`.trim()} aria-labelledby={titleId}>
      <div className="win-bar">
        {onClose ? (
          <button type="button" className="win-close" onClick={onClose} aria-label={closeLabel} title={closeLabel} />
        ) : (
          <span className="win-close win-close--idle" aria-hidden="true" />
        )}
        <h2 className="win-title" id={titleId}>
          {title}
        </h2>
        {meta ? <span className="win-meta">{meta}</span> : <span className="win-meta win-meta--empty" aria-hidden="true" />}
      </div>
      <div className="win-body">{children}</div>
    </section>
  );
}
