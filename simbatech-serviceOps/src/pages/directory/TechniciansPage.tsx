import React, {useMemo, useState} from 'react';
import {Search} from 'lucide-react';
import {useAppData} from '../../context/AppDataContext';
import {useRouter} from '../../context/RouterContext';
import {Button, Card, StatusBadge} from '../../components/ui/Primitives';

export const TechniciansPage: React.FC = () => {
  const {technicians} = useAppData();
  const {navigate} = useRouter();

  const [search, setSearch] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return technicians.filter((t) => {
      if (availabilityFilter !== 'all' && t.availability !== availabilityFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.teamName.toLowerCase().includes(q) ||
        t.skills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [technicians, search, availabilityFilter]);

  return (
    <div className="p-4 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Technicians & Availability</h1>
          <p className="text-body-md text-on-surface-muted">
            Monitor field crew certifications, live shift status, active workload, and first-time fix rates.
          </p>
        </div>
        <Button variant="secondary" onClick={() => navigate('/teams')}>
          Manage Teams
        </Button>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 text-on-surface-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search technician name, team, or skill..."
            className="w-full pl-9 pr-3 py-1.5 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface focus:border-secondary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by availability"
          value={availabilityFilter}
          onChange={(e) => setAvailabilityFilter(e.target.value)}
          className="py-1.5 pl-3 pr-8 rounded-sm bg-surface border border-outline-strong text-body-sm text-on-surface"
        >
          <option value="all">All Availability</option>
          <option value="Available">Available</option>
          <option value="On Job">On Job</option>
          <option value="Off Duty">Off Duty</option>
          <option value="On Leave">On Leave</option>
        </select>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((tech) => (
          <Card key={tech.id} className="p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                  {tech.initials}
                </div>
                <div>
                  <h2 className="font-title text-title-md text-on-surface">{tech.name}</h2>
                  <p className="text-body-sm text-on-surface-muted">
                    {tech.teamName} · {tech.city}
                  </p>
                </div>
              </div>
              <StatusBadge status={tech.availability} />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {tech.skills.map((skill) => (
                <span
                  key={skill}
                  className="px-2 py-0.5 rounded-xs bg-surface-subtle border border-outline text-label-sm text-on-surface"
                >
                  {skill}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-outline text-center">
              <div>
                <p className="text-label-sm text-on-surface-muted">Active</p>
                <p className="font-headline text-headline-sm text-on-surface tabular-nums">{tech.activeJobsCount}</p>
              </div>
              <div>
                <p className="text-label-sm text-on-surface-muted">FTF Rate</p>
                <p className="font-headline text-headline-sm text-on-surface tabular-nums">{tech.firstTimeFixRate}%</p>
              </div>
              <div>
                <p className="text-label-sm text-on-surface-muted">Rating</p>
                <p className="font-headline text-headline-sm text-on-surface tabular-nums">{tech.avgRating}/5</p>
              </div>
            </div>

            <Button variant="secondary" size="sm" onClick={() => navigate(`/technicians/${tech.id}`)}>
              View Performance Profile
            </Button>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default TechniciansPage;
