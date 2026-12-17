'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Flag, Send, Trophy, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/apiClient';

interface RivalItem {
  id: string;
  username: string;
  level: number;
  xp: number;
  territoryCount: number;
  canPush: boolean;
}

export function RaceChallengePanel() {
  const [rivals, setRivals] = useState<RivalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [customUsername, setCustomUsername] = useState('');
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadRivals = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<{ success: boolean; data: RivalItem[] }>('/notifications/rivals');
      setRivals(res.data?.data || []);
    } catch {
      // ignore if unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRivals();
  }, [loadRivals]);

  const handleChallenge = async (username: string) => {
    const clean = username.trim();
    if (!clean) return;
    setSendingTo(clean);
    setFeedback(null);
    try {
      const res = await apiClient.post<{
        success: boolean;
        message?: string;
        data?: { deliveredPush: number; targetUsername: string };
      }>('/notifications/challenge', { targetUsername: clean });
      const pushCount = res.data?.data?.deliveredPush ?? 0;
      setFeedback({
        type: 'ok',
        text:
          pushCount > 0
            ? `Race challenge push notification sent to @${res.data?.data?.targetUsername || clean}!`
            : `Live race challenge sent to @${res.data?.data?.targetUsername || clean} (they'll see it in-app when online).`,
      });
      if (clean === customUsername.trim()) setCustomUsername('');
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.response?.data?.message || err?.message || 'Could not send challenge.',
      });
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <Card className="border-[#20282b] bg-[#121719]">
      <CardHeader className="border-b border-[#20282b] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2dd4bf]/15 border border-[#2dd4bf]/30 text-[#2dd4bf]">
            <Flag className="h-4.5 w-4.5" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold text-white">
              Challenge Rivals to Race
            </CardTitle>
            <CardDescription>
              Send a targeted PWA push notification to nudge a runner onto the map.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleChallenge(customUsername);
          }}
          className="flex gap-2"
        >
          <Input
            value={customUsername}
            onChange={(e) => setCustomUsername(e.target.value)}
            placeholder="Enter rival username…"
            className="bg-black/40 border-white/10 text-sm text-white"
          />
          <Button
            type="submit"
            disabled={!customUsername.trim() || sendingTo !== null}
            className="shrink-0 bg-[#2dd4bf] text-[#071011] font-bold hover:bg-[#14b8a6]"
          >
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Challenge
          </Button>
        </form>

        {feedback && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              feedback.type === 'ok'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <p className="text-xs text-[#949494] py-4 text-center">Loading active racers…</p>
        ) : rivals.length === 0 ? (
          <div className="py-4 text-center text-xs text-[#949494] flex flex-col items-center gap-1.5">
            <Users className="h-6 w-6 text-gray-600" />
            No other racers found yet.
          </div>
        ) : (
          <div className="space-y-2">
            {rivals.slice(0, 8).map((rival) => (
              <div
                key={rival.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#20282b] bg-[#0e1315] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white truncate">@{rival.username}</span>
                    <span className="text-[10px] font-semibold text-[#2dd4bf] bg-[#2dd4bf]/10 px-2 py-0.5 rounded-full">
                      Lv.{rival.level}
                    </span>
                    {rival.canPush && (
                      <span
                        title="Push alerts enabled"
                        className="inline-flex items-center gap-1 text-[10px] text-emerald-300"
                      >
                        <BellRing className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#949494] flex items-center gap-2 mt-0.5">
                    <span className="flex items-center gap-1">
                      <Trophy className="h-3 w-3 text-amber-400" />
                      {rival.territoryCount} hexes
                    </span>
                    <span>•</span>
                    <span>{rival.xp.toLocaleString('en-US')} XP</span>
                  </p>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={sendingTo === rival.username}
                  onClick={() => void handleChallenge(rival.username)}
                  className="h-8 rounded-full border-[#2dd4bf]/30 bg-[#2dd4bf]/10 text-[#2dd4bf] hover:bg-[#2dd4bf]/20 text-xs font-bold shrink-0"
                >
                  {sendingTo === rival.username ? 'Sending…' : 'Race Nudge'}
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
