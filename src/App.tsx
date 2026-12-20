import { useEffect, useState } from 'react';
import { Landing } from './ui/Landing';
import { Planner } from './ui/Planner';
import { GuestView } from './ui/GuestView';
import { Toasts } from './ui/Widgets';

function useHashRoute() {
  const get = () => window.location.hash.replace(/^#/, '') || '/';
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => setRoute(get());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export default function App() {
  const route = useHashRoute();
  return (
    <>
      {route.startsWith('/planner') ? <Planner /> : route.startsWith('/seat') ? <GuestView /> : <Landing />}
      <Toasts />
    </>
  );
}
