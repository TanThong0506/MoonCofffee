import { NewsDesk, WorkspaceApp } from '@moon-coffee/mobile-common';

export default function App() {
  return <WorkspaceApp app="MoonStaff" icon={require('./assets/icon.png')}
    cover={require('../moon-coffee/assets/coffee-and-chill.webp')} staff Management={NewsDesk} />;
}
