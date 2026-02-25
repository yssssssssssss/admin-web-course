import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'KEWAY∞',
  description: '课程目录管理页面',
};

export default function CourseCatalogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
    </>
  );
}