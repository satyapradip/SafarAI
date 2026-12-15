import type { Metadata } from 'next';
import Link from 'next/link';
import { PolicyLayout, PolicySection } from '@/components/landing/PolicyLayout';

export const metadata: Metadata = {
  title: 'Privacy notice',
  description: 'How SafarAI uses account, trip and location data, and how to request deletion.',
};

export default function PrivacyPage() {
  return (
    <PolicyLayout title="Privacy notice">
      <p>This notice describes the data used to provide SafarAI’s trip-planning and account features.</p>
      <PolicySection title="Accounts and trips">
        <p>SafarAI uses your name, email and password hash to operate your account. Your account can hold vehicle details, trip locations and measurements, mileage, charging slot holds, expenses and journal notes. These records support the features you choose to use.</p>
      </PolicySection>
      <PolicySection title="Location and emergency help">
        <p>Your browser asks before sharing device location. Live Trip stores the latest accepted position and clears it when the trip completes or is cancelled. An incident you choose to save contains its time and coordinates. You can read it for 24 hours before it expires. Expired rows are removed periodically.</p>
        <p>If you call a helpline, you decide what to tell the operator. Saving an incident alerts nobody.</p>
      </PolicySection>
      <PolicySection title="Services used to plan your trip">
        <p>Place searches can send search terms to the geocoding provider. Maps can request tiles from OpenStreetMap and other configured map services. When available, route, elevation and weather providers receive the relevant locations. If you use the assistant, the configured AI service can receive your prompt and the trip or location context shown in the interface.</p>
      </PolicySection>
      <PolicySection title="Cookies, browser storage and retention">
        <p>A secure cookie keeps you signed in on this browser. After 24 hours of inactivity, you need to sign in again. On a shared device, sign out before you leave. Browser storage remembers some interface preferences and planning drafts. The current site uses no marketing or optional analytics cookies. Unsaved server-side trip plans expire after 24 hours. Saved account and trip records support your ongoing use of the service.</p>
      </PolicySection>
      <PolicySection title="Your data and deletion requests">
        <p>Use <Link href="/profile#account-data" className="font-semibold text-azure-700 underline">Privacy and account data in Profile</Link> to submit and check an account deletion request. Submitting a request leaves the account open while the request is reviewed. Backup retention and any legally required retention may affect when copies can be removed.</p>
      </PolicySection>
    </PolicyLayout>
  );
}
