import { createRootRoute, createRoute, createRouter, Navigate } from '@tanstack/react-router';
import { AccountPage } from './AccountPage.tsx';
import { DuelPage, TrainingPage } from './DuelPages.tsx';
import { MenuPage } from './MenuPage.tsx';
import { RankingPage } from './RankingPage.tsx';
import { RoomsPage } from './RoomsPage.tsx';
import { Shell } from './Shell.tsx';

const root = createRootRoute({
  component: Shell,
  notFoundComponent: () => <Navigate to="/" replace />,
});
const menu = createRoute({ getParentRoute: () => root, path: '/', component: MenuPage });
const training = createRoute({ getParentRoute: () => root, path: '/treino', component: TrainingPage });
const account = createRoute({ getParentRoute: () => root, path: '/conta', component: AccountPage });
const ranking = createRoute({ getParentRoute: () => root, path: '/ranking', component: RankingPage });
const rooms = createRoute({ getParentRoute: () => root, path: '/salas', component: RoomsPage });
export const duelRoute = createRoute({
  getParentRoute: () => root,
  path: '/duelo/$code',
  component: function Duel() {
    return <DuelPage code={duelRoute.useParams().code.toUpperCase()} />;
  },
});

export const router = createRouter({
  routeTree: root.addChildren([menu, rooms, training, account, ranking, duelRoute]),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
