import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page" style={{ display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
        <div className="page-bg" />
        <div style={{ maxWidth: 460 }}>
          <h1 className="page-title">Ups, da ist etwas schiefgelaufen.</h1>
          <p className="page-lead">{this.state.error.message}</p>
          <button className="btn btn-primary" onClick={() => location.reload()}>
            Neu laden
          </button>
        </div>
      </div>
    )
  }
}
