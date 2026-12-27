import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Neoenergia Manager',
  description: 'Gestão de consumo de energia, unidades consumidoras e cobranças automáticas.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
