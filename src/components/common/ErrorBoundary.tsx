import React from 'react';
import {AlertTriangle, ArrowLeft, Home, RefreshCw, ShieldAlert} from 'lucide-react';
import {useAuth} from '../../context/AuthContext';
import {useRouter} from '../../context/RouterContext';
import {ROLE_METADATA} from '../../data/seedData';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode; onReset?: () => void},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode; onReset?: () => void}) {
    super(props);
    this.state = {hasError: false, errorMessage: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  handleRetry = () => {
    this.setState({hasError: false, errorMessage: ''});
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[420px] flex items-center justify-center p-6 bg-surface">
          <div className="w-full max-w-md bg-surface-card border border-outline rounded-md p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-sm bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-headline text-headline-sm text-on-surface">Something went wrong</h2>
                <p className="text-body-sm text-on-surface-muted mt-1">
                  The workspace encountered an unexpected UI exception and safely isolated the failure.
                </p>
              </div>
            </div>
            <div className="p-3 rounded-sm bg-surface-subtle border border-outline font-mono text-mono-sm text-on-surface break-words">
              {this.state.errorMessage}
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-secondary text-on-secondary text-label-md font-label hover:opacity-95 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Reload View
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export const RouteSuspenseFallback: React.FC = () => (
  <div className="p-4 lg:p-6 flex flex-col gap-5 animate-pulse" aria-busy="true" aria-label="Loading view">
    <div className="h-8 w-56 rounded-sm bg-surface-subtle" />
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="h-24 rounded-md bg-surface-card border border-outline" />
      <div className="h-24 rounded-md bg-surface-card border border-outline" />
      <div className="h-24 rounded-md bg-surface-card border border-outline" />
      <div className="h-24 rounded-md bg-surface-card border border-outline" />
    </div>
    <div className="h-72 rounded-md bg-surface-card border border-outline" />
  </div>
);

export const ForbiddenView: React.FC<{reason: string}> = ({reason}) => {
  const {currentUser} = useAuth();
  const {navigate, goBack} = useRouter();
  const homeRoute = currentUser ? ROLE_METADATA[currentUser.role].defaultRoute : '/sign-in';

  return (
    <div className="min-h-[480px] flex items-center justify-center p-6">
      <div className="w-full max-w-lg bg-surface-card border border-outline rounded-md p-6 shadow-sm flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-sm bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="font-mono text-mono-sm text-danger">HTTP 403 · ACCESS RESTRICTED</span>
            <h1 className="font-headline text-headline-md text-on-surface mt-0.5">
              Authorization Clearance Required
            </h1>
            <p className="text-body-sm text-on-surface-muted mt-1">{reason}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-outline">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-outline-strong bg-surface text-on-surface text-label-md font-label hover:bg-surface-subtle whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Go Back
          </button>
          <button
            type="button"
            onClick={() => navigate(homeRoute)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-secondary text-on-secondary text-label-md font-label hover:opacity-95 whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            Return to My Workspace
          </button>
        </div>
      </div>
    </div>
  );
};

export const NotFoundView: React.FC<{path: string}> = ({path}) => {
  const {currentUser} = useAuth();
  const {navigate} = useRouter();
  const homeRoute = currentUser ? ROLE_METADATA[currentUser.role].defaultRoute : '/sign-in';

  return (
    <div className="min-h-[480px] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface-card border border-outline rounded-md p-6 shadow-sm flex flex-col gap-4">
        <div>
          <span className="font-mono text-mono-sm text-on-surface-muted">404 · NOT FOUND</span>
          <h1 className="font-headline text-headline-md text-on-surface mt-1">Route Not Found</h1>
          <p className="text-body-sm text-on-surface-muted mt-1">
            No workspace view exists at <span className="font-mono text-on-surface">{path}</span>.
          </p>
        </div>
        <div className="flex justify-end pt-3 border-t border-outline">
          <button
            type="button"
            onClick={() => navigate(homeRoute)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-secondary text-on-secondary text-label-md font-label hover:opacity-95 whitespace-nowrap shrink-0"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            Go to Workspace
          </button>
        </div>
      </div>
    </div>
  );
};
