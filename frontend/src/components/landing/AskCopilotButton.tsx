'use client';

import { MessageSquareText } from 'lucide-react';
import { useCopilot } from '@/components/copilot/FloatingCoPilotButton';
import { Button } from '@/components/ui/button';

export function AskCopilotButton() {
  const { open } = useCopilot();
  return <Button size="lg" variant="secondary" onClick={open}><MessageSquareText className="h-4 w-4" aria-hidden="true" />Ask SafarAI</Button>;
}
