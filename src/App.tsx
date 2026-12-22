import { useState, useEffect, useCallback } from 'react';
import { PromptInput } from './components/PromptInput';
import { ComponentCard } from './components/ComponentCard';
import { StreamingCard } from './components/StreamingCard';
import { Window } from './components/Window';
import { useComponentGenerator } from './hooks/useComponentGenerator';
import { useLocalStorageState } from './hooks/useLocalStorageState';
import { parseProvider, parseApiKeys, parseHistory } from './utils/parseStored';
import { addToHistory } from './utils/promptHistory';
import type { Provider } from './types';
import './App.css';

const PROVIDER_CONFIG = {
  anthropic: { label: 'Anthropic', placeholder: 'sk-ant-...' },
  google: { label: 'Google', placeholder: 'AIza...' },
} as const;

function App() {
  const [apiKeys, setApiKeys] = useLocalStorageState<Record<Provider, string>>(
    'rcg:apiKeys',
    { anthropic: '', google: '' },
    parseApiKeys,
  );
  const [promptHistory, setPromptHistory] = useLocalStorageState<string[]>(
    'rcg:promptHistory',
    [],
    (raw) => (Array.isArray(raw) ? parseHistory(raw) : null),
  );
  const [showKey, setShowKey] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState('');
  const [provider, setProvider] = useLocalStorageState<Provider>('rcg:provider', 'google', parseProvider);
  const [envKeys, setEnvKeys] = useState<Record<Provider, boolean>>({
    anthropic: false,
    google: false,
  });
  const { components, isLoading, streamingCode, error, generate, removeComponent, clearAll } =
    useComponentGenerator();

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setEnvKeys(data.envKeys))
      .catch(() => {});
  }, []);

  const apiKey = apiKeys[provider];
  const hasEnvKey = envKeys[provider];

  // 스트리밍 중 델타마다 App이 리렌더되므로, 카드가 memo로 건너뛰도록 참조를 고정한다.
  const handleGenerate = useCallback(
    (prompt: string) => {
      if (!apiKey.trim() && !hasEnvKey) {
        alert(`${PROVIDER_CONFIG[provider].label} API 키를 입력하거나 .env에 설정해주세요.`);
        return;
      }
      setPromptHistory((prev) => addToHistory(prev, prompt));
      setPendingPrompt(prompt);
      generate(prompt, apiKey || undefined, provider);
    },
    [apiKey, hasEnvKey, provider, setPromptHistory, generate],
  );

  const handleProviderChange = (newProvider: Provider) => {
    setProvider(newProvider);
  };

  const activeProvider = PROVIDER_CONFIG[provider].label;

  return (
    <div className="app">
      <header className="menubar">
        <span className="menubar-brand">RC</span>
        <span className="menubar-name">React 컴포넌트 생성기</span>
        <dl className="menubar-meta" aria-label="현재 작업 상태">
          <div>
            <dt>제공자</dt>
            <dd>{activeProvider}</dd>
          </div>
          <div>
            <dt>컴포넌트</dt>
            <dd>{components.length}</dd>
          </div>
        </dl>
      </header>

      <div className="desktop">
        <div className="hero">
          <h1>프롬프트로 만드는 UI 워크벤치</h1>
          <p>만들고 싶은 화면을 글로 적으면, React 컴포넌트가 창으로 열려요. 미리보고, 코드도 바로 가져가세요.</p>
        </div>

        <main className="workspace">
          <Window title="무엇을 만들까요?" className="composer-panel">
            <PromptInput onGenerate={handleGenerate} isLoading={isLoading} history={promptHistory} />
          </Window>

          <Window title="실행 설정" className="settings-panel">
            <div className="provider-select">
              <label htmlFor="provider">Provider</label>
              <select
                id="provider"
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as Provider)}
              >
                {Object.entries(PROVIDER_CONFIG).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="api-key-input">
              <label htmlFor="api-key">API Key</label>
              <div className="api-key-field">
                <input
                  id="api-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKeys((prev) => ({ ...prev, [provider]: e.target.value }))}
                  placeholder={
                    hasEnvKey
                      ? '서버 키 사용 중 (직접 입력으로 덮어쓰기 가능)'
                      : PROVIDER_CONFIG[provider].placeholder
                  }
                />
                <button
                  className="btn-toggle-key"
                  onClick={() => setShowKey(!showKey)}
                  type="button"
                >
                  {showKey ? '숨기기' : '보기'}
                </button>
              </div>
              <p className={`key-status ${hasEnvKey ? 'key-status--ready' : ''}`}>
                {hasEnvKey ? '.env 키가 연결되어 있습니다.' : '직접 입력하거나 서버 환경변수를 설정하세요.'}
              </p>
            </div>
          </Window>
        </main>

        {error && (
          <div className="error-banner" role="alert">
            <span className="error-icon" aria-hidden="true">!</span>
            <p>{error}</p>
          </div>
        )}

        <section className="results-section" aria-label="생성 결과">
          {components.length > 0 && (
            <div className="results-header">
              <h2>생성된 컴포넌트 {components.length}개</h2>
              <button className="btn-clear" onClick={clearAll}>
                전체 삭제
              </button>
            </div>
          )}

          {components.length === 0 && !isLoading && (
            <Window title="비어 있음" className="empty-state">
              <div className="empty-inner">
                <div className="empty-preview" aria-hidden="true">
                  <div className="empty-canvas">
                    <div className="empty-card empty-card--primary" />
                    <div className="empty-card" />
                    <div className="empty-card empty-card--wide" />
                  </div>
                </div>
                <div className="empty-copy">
                  <h3>새 컴포넌트를 생성해보세요.</h3>
                  <p>위 입력창에 만들고 싶은 UI를 적고 컴포넌트 생성을 누르면, 결과가 여기에 창으로 열립니다.</p>
                </div>
              </div>
            </Window>
          )}

          {isLoading && <StreamingCard prompt={pendingPrompt} code={streamingCode ?? ''} />}

          <div className="results-grid">
            {components.map((component) => (
              <ComponentCard
                key={component.id}
                component={component}
                onRemove={removeComponent}
                onRegenerate={handleGenerate}
                isLoading={isLoading}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default App;
