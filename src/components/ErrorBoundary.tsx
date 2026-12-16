"use client";

import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: (reset: () => void) => ReactNode;
}
interface State {
  error: Error | null;
}

// 클라이언트 런타임 에러를 잡아 앱 전체 크래시를 방지
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback(this.reset);
      return (
        <div className="mx-auto max-w-md space-y-3 px-5 py-10 text-center" role="alert">
          <p className="text-[18px] font-bold text-ink">이 부분을 그리다 문제가 생겼어요</p>
          <p className="text-[14px] text-ink-2">{this.state.error.message}</p>
          <button type="button" onClick={this.reset} className="btn-primary">
            다시 시도
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
