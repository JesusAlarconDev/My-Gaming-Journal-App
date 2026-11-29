import type { ReactNode } from 'react';
import { Brand } from '@/app/layout/Brand';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';

interface AuthLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
}

/** The sign-in and sign-up pages: the journal's name and a sheet of paper, without navigation. */
export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col items-center px-4 py-10 sm:py-16">
      <div className="mb-8">
        <Brand />
      </div>
      <main id="main" className="w-full max-w-md">
        <Card className="p-6 sm:p-8">
          <PageHeader title={title} description={description} />
          {children}
        </Card>
      </main>
    </div>
  );
}
