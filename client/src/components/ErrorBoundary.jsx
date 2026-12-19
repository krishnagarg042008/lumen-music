import React from 'react';
import { RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error, info) {
    console.error('Lumen UI crash:', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex h-dvh w-screen items-center justify-center bg-[#050508] p-6 text-white">
        <div className="glass-panel max-w-md rounded-3xl p-8 text-center">
          <p className="font-mono-hud text-[10px] tracking-[0.26em] text-white/45">
            LUMEN // RECOVERY MODE
          </p>
          <h1 className="font-editorial mt-3 text-4xl italic text-white">
            Something drifted off-beat
          </h1>
          <p className="mt-3 text-xs leading-relaxed text-white/55">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-mono-hud mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-2.5 text-[11px] font-semibold tracking-[0.18em] text-black transition hover:scale-[1.03]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            RELOAD LUMEN
          </button>
        </div>
      </div>
    );
  }
}
