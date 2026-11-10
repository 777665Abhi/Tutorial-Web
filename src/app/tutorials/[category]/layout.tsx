import Link from 'next/link';
import { getTopicsForCategory, Topic } from '@/lib/content';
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
        <ul style={{ listStyle: 'none' }}>
          <li>
            <Link href={`/tutorials/${params.category}`} className="sidebar-link">
              Course Home
            </Link>
          </li>
          {topics.map((topic: Topic) => (
            <li key={topic.slug}>
              <Link href={`/tutorials/${params.category}/${topic.slug}`} className="sidebar-link">
                {topic.title}
              </Link>
            </li>
          ))}
        </ul>
      </aside>

      {/* Main Content Area */}
      <main className="tutorial-main">
        {children}
      </main>
    </div>
  );
}
