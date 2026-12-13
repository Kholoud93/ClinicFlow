import { Component, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ErrorState } from './ErrorState.tsx'

type BoundaryProps = { children: ReactNode; resetKey: string }
type BoundaryState = { failed: boolean; resetKey: string }

/** Catches a page that fails to load or draw, so the app shows a retry instead of a blank screen. */
class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // Going to another page clears the error.
  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState) {
    return props.resetKey === state.resetKey ? null : { failed: false, resetKey: props.resetKey }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="p-4">
          <ErrorState onRetry={() => window.location.reload()} />
        </div>
      )
    }
    return this.props.children
  }
}

export function PageErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <Boundary resetKey={pathname}>{children}</Boundary>
}
