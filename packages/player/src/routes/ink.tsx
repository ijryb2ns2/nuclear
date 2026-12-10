import { createFileRoute } from '@tanstack/react-router';

import { InkView } from '../views/Ink/InkView';

export const Route = createFileRoute('/ink')({
  component: InkView,
});
