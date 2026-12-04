import type { Metadata } from 'next';
import { PolicyLayout, PolicySection } from '@/components/landing/PolicyLayout';

export const metadata: Metadata = {
  title: 'Terms of service',
  description: 'The scope and limitations of SafarAI planning, vehicle, charging and emergency features.',
};

export default function TermsPage() {
  return (
    <PolicyLayout title="Terms of service">
      <PolicySection title="Using your account">
        <p>Keep your sign-in details private and enter information you have permission to use. Use SafarAI lawfully and respect other users’ accounts, privacy and access controls.</p>
      </PolicySection>
      <PolicySection title="Planning and driving">
        <p>Routes, times, energy and range are planning information. Conditions on the road can change. Follow road signs, charge according to your vehicle’s needs, and check provider information before relying on a stop.</p>
        <p>Third-party providers may have incomplete coverage or unavailable data. Check charger compatibility, access and operating status with the operator.</p>
      </PolicySection>
      <PolicySection title="Charging holds and payments">
        <p>Where offered, a SafarAI slot hold is a local record. Confirm a reservation with the charger operator. SafarAI currently collects no payments. For a purchase from an operator, use that operator’s cancellation and refund process.</p>
      </PolicySection>
      <PolicySection title="Emergency help">
        <p>Call an emergency number directly when you need help. Saving an incident in SafarAI creates a private record and sends no alert.</p>
      </PolicySection>
      <PolicySection title="Questions and disputes">
        <p>For issues about an external provider’s service, use that provider’s support process. Statutory rights and remedies apply according to the relevant law.</p>
      </PolicySection>
    </PolicyLayout>
  );
}
