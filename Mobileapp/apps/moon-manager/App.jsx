import { WorkspaceApp } from '@moon-coffee/mobile-common';
import WeeklyReport from './WeeklyReport';
import Management from './Management';

export default function App() {
  return <WorkspaceApp app="MoonManager" icon={require('./assets/icon.png')} Report={WeeklyReport} Management={Management} />;
}
