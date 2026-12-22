import { AppLoader } from '@/features/shell/app-loader';

export default function Page() {
  return (
    <main>
      <AppLoader />
      <noscript>
        <p className="p-4">Overhead draws a live globe in your browser and needs JavaScript to do it.</p>
      </noscript>
    </main>
  );
}
