'use client';

import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import { Resource } from '../types';
import DesktopHome from '../components/home/DesktopHome';
import MobileHomeDeck from '../components/home/MobileHomeDeck';

export default function Home() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [semesterSubjectsCount, setSemesterSubjectsCount] = useState<number[]>(Array(8).fill(0));
  const [semesterResourcesCount, setSemesterResourcesCount] = useState<number[]>(Array(8).fill(0));
  const [totalSubjects, setTotalSubjects] = useState(0);
  const [totalResources, setTotalResources] = useState(0);
  const [recentResources, setRecentResources] = useState<Resource[]>([]);

  const handleRetry = useCallback(() => {
    setRetryTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSharedHomeData() {
      setLoading(true);
      setError(null);

      try {
        // Single shared parallel fetch for both Desktop & Mobile (zero duplicate API calls, no /api/health ping)
        const [subjectsRes, resourcesRes] = await Promise.all([
          api.getSubjects(undefined, undefined, { page: 1, limit: 100 }, controller.signal),
          api.getResources({ page: 1, limit: 6 }, controller.signal),
        ]);

        if (controller.signal.aborted) return;

        if (subjectsRes.success && subjectsRes.data) {
          const subCounts = Array(8).fill(0);
          const resCounts = Array(8).fill(0);
          let resTotal = 0;

          subjectsRes.data.forEach((sub) => {
            if (sub.semester >= 1 && sub.semester <= 8) {
              subCounts[sub.semester - 1]++;
              const count = sub._count?.resources || 0;
              resCounts[sub.semester - 1] += count;
              resTotal += count;
            }
          });

          setSemesterSubjectsCount(subCounts);
          setSemesterResourcesCount(resCounts);
          setTotalSubjects(subjectsRes.pagination?.total ?? subjectsRes.data.length);
          setTotalResources(resourcesRes.pagination?.total ?? resTotal);
        } else {
          setError(subjectsRes.message || 'Unable to load academic catalog.');
        }

        if (resourcesRes.success && resourcesRes.data) {
          setRecentResources(resourcesRes.data);
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) return;
        setError('Unable to connect to the portal backend. Please try again.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadSharedHomeData();
    return () => controller.abort();
  }, [retryTick]);

  const sharedProps = {
    loading,
    error,
    semesterSubjectsCount,
    semesterResourcesCount,
    totalSubjects,
    totalResources,
    recentResources,
    onRetry: handleRetry,
  };

  return (
    <>
      <DesktopHome {...sharedProps} />
      <MobileHomeDeck {...sharedProps} />
    </>
  );
}
