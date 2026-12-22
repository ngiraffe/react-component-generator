import { useState } from 'react';
import { validatePrompt, PROMPT_MAX_LENGTH } from '../utils/validatePrompt';

interface PromptInputProps {
  onGenerate: (prompt: string) => void;
  isLoading: boolean;
  /** 최근에 생성한 프롬프트 (최신순) */
  history?: string[];
}

const EXAMPLES = [
  'SaaS 관리자용 KPI 카드 3개. 매출, 활성 사용자, 전환율을 비교 가능한 형태로 표시',
  '설정 페이지의 알림 토글 패널. 이메일, 슬랙, 주간 리포트 옵션 포함',
  '검색 필터 바. 상태, 담당자, 날짜 범위를 선택하고 결과 수를 보여주는 UI',
  '온보딩 체크리스트. 5단계 진행률과 완료/대기 상태를 보여주는 카드',
  '요금제 비교 카드 3개. 추천 플랜을 강조하고 CTA 버튼 포함',
  '테이블 행 상세보기 패널. 선택한 고객의 기본 정보와 최근 활동 표시',
];

export function PromptInput({ onGenerate, isLoading, history = [] }: PromptInputProps) {
  const [prompt, setPrompt] = useState('');
  const validation = validatePrompt(prompt);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim() && validation.valid && !isLoading) {
      onGenerate(prompt.trim());
    }
  };

  const handleExampleClick = (example: string) => {
    setPrompt(example);
  };

  return (
    <div className="prompt-section">
      <form onSubmit={handleSubmit} className="prompt-form">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="예: 고객 목록 테이블 위에 들어갈 검색 필터 바를 만들어줘. 상태, 담당자, 날짜 범위 필터가 필요해."
          className="prompt-textarea"
          aria-label="만들고 싶은 컴포넌트 설명"
          aria-invalid={!validation.valid}
          aria-describedby={validation.valid ? undefined : 'prompt-error'}
          rows={3}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              handleSubmit(e);
            }
          }}
        />
        {validation.error && (
          <p id="prompt-error" className="prompt-error" role="alert">
            {validation.error}
          </p>
        )}
        <div className="prompt-actions">
          <p className="prompt-hint">Ctrl + Enter로 바로 생성할 수 있어요.</p>
          <span className={`prompt-counter ${validation.valid ? '' : 'prompt-counter--over'}`.trim()}>
            {validation.length} / {PROMPT_MAX_LENGTH}
          </span>
          <button
            type="submit"
            className="btn-generate"
            disabled={!prompt.trim() || !validation.valid || isLoading}
          >
            {isLoading ? (
              <span className="loading-spinner">생성 중...</span>
            ) : (
              '컴포넌트 생성'
            )}
          </button>
        </div>
      </form>
      {history.length > 0 && (
        <div className="prompt-history">
          <span className="examples-label">최근 입력</span>
          {history.slice(0, 5).map((item) => (
            <button
              key={item}
              className="example-chip"
              onClick={() => handleExampleClick(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
      )}
      <div className="prompt-examples">
        <span className="examples-label">막막하다면 예시로 시작해보세요</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            className="example-chip"
            onClick={() => handleExampleClick(example)}
            type="button"
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}
