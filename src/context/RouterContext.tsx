import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {useAuth} from './AuthContext';
import {useAppData} from './AppDataContext';
import {evaluateRouteMiddleware, MiddlewareEvaluation, RouteSeoMeta} from '../middleware/routeMiddleware';

interface RouterContextValue {
  pathname: string;
  search: string;
  query: URLSearchParams;
  evaluation: MiddlewareEvaluation;
  params: Record<string, string>;
  seo: RouteSeoMeta;
  navigate: (to: string, options?: {replace?: boolean}) => void;
  goBack: () => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

const DEFAULT_SEO: RouteSeoMeta = {
  title: 'Simbatech ServiceOps — Field Service & Operations Platform',
  description:
    'Multi-tenant field service management, dispatch scheduling, asset maintenance, SLA compliance, and customer portal platform.',
};

function splitTarget(to: string): {pathname: string; search: string} {
  const [rawPath, rawSearch] = to.split('?');
  const pathname = rawPath ? (rawPath.startsWith('/') ? rawPath : `/${rawPath}`) : '/';
  const search = rawSearch ? `?${rawSearch}` : '';
  return {pathname, search};
}

export const RouterProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {currentUser, permissionMatrix} = useAuth();
  const {organizations} = useAppData();

  const [locationState, setLocationState] = useState<{pathname: string; search: string}>(() => ({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  }));

  useEffect(() => {
    const onPopState = () => {
      setLocationState({
        pathname: window.location.pathname || '/',
        search: window.location.search || '',
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: {replace?: boolean}) => {
    const next = splitTarget(to);
    const fullUrl = `${next.pathname}${next.search}`;
    if (options?.replace) {
      window.history.replaceState({}, '', fullUrl);
    } else {
      window.history.pushState({}, '', fullUrl);
    }
    setLocationState(next);
    window.scrollTo({top: 0, behavior: 'auto'});
  }, []);

  const goBack = useCallback(() => {
    window.history.back();
  }, []);

  const evaluation = useMemo(
    () =>
      evaluateRouteMiddleware({
        pathname: locationState.pathname,
        currentUser,
        organizations,
        permissionMatrix,
      }),
    [locationState.pathname, currentUser, organizations, permissionMatrix],
  );

  // Execute middleware redirects cleanly without leaving stale intermediate history entries
  useEffect(() => {
    if (evaluation.status === 'redirect') {
      const target = splitTarget(evaluation.to);
      if (target.pathname !== locationState.pathname || target.search !== locationState.search) {
        window.history.replaceState({}, '', evaluation.to);
        setLocationState(target);
      }
    }
  }, [evaluation, locationState.pathname, locationState.search]);

  const params = useMemo(() => {
    if (evaluation.status === 'ok' || evaluation.status === 'forbidden') {
      return evaluation.matched.params;
    }
    return {};
  }, [evaluation]);

  const seo = useMemo(() => {
    if (evaluation.status === 'ok') {
      return evaluation.matched.route.seo;
    }
    if (evaluation.status === 'forbidden') {
      return {
        title: '403 Access Restricted — Simbatech ServiceOps',
        description: 'Role-based authorization prevented access to the requested resource.',
      };
    }
    if (evaluation.status === 'not_found') {
      return {
        title: '404 Page Not Found — Simbatech ServiceOps',
        description: 'The requested Simbatech ServiceOps page could not be found.',
      };
    }
    return DEFAULT_SEO;
  }, [evaluation]);

  const query = useMemo(() => new URLSearchParams(locationState.search), [locationState.search]);

  return (
    <RouterContext.Provider
      value={{
        pathname: locationState.pathname,
        search: locationState.search,
        query,
        evaluation,
        params,
        seo,
        navigate,
        goBack,
      }}
    >
      {children}
    </RouterContext.Provider>
  );
};

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used within RouterProvider');
  }
  return ctx;
}

interface LinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export const Link: React.FC<LinkProps> = ({to, onClick, children, ...rest}) => {
  const {navigate} = useRouter();
  return (
    <a
      href={to}
      onClick={(e) => {
        if (onClick) onClick(e);
        if (!e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          navigate(to);
        }
      }}
      {...rest}
    >
      {children}
    </a>
  );
};
