import { getTopicsForCategory } from '@/lib/content';
import SidebarNav from './SidebarNav';
import './category.css';

export default async function CategoryLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { category: string };
}) {
  const topics = getTopicsForCategory(params.category);

  const formatCategoryName = (cat: string) => {
    return cat.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  return (
    <div className="container tutorial-layout">
      {/* Left Sidebar Curriculum (Glass) */}
      <aside className="glass-panel tutorial-sidebar">
        <h3 className="text-gradient" style={{ marginBottom: '1.5rem', paddingLeft: '1rem', fontSize: '1.2rem' }}>
          {formatCategoryName(params.category)}
        </h3>
        <SidebarNav category={params.category} topics={topics} />
      </aside>

      {/* Main Content Area */}
      <main className="tutorial-main">
        {children}
      </main>
    </div>
  );
}
