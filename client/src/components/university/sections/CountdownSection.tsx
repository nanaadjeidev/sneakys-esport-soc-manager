import { useState, useEffect, useRef } from 'react';
import { PageSection } from '../../../types/universityProfile';
import SectionHeading from './SectionHeading';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function calcTimeLeft(target: Date): TimeLeft {
  const diff = target.getTime() - Date.now();
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  return { days, hours, minutes, seconds, expired: false };
}

const Digit = ({ value, label, accentColor }: { value: number; label: string; accentColor: string }) => (
  <div className="flex flex-col items-center gap-1">
    <div
      className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl flex items-center justify-center text-2xl sm:text-3xl font-bold tabular-nums"
      style={{ backgroundColor: `${accentColor}18`, border: `1px solid ${accentColor}33`, color: accentColor }}
    >
      {String(value).padStart(2, '0')}
    </div>
    <span className="text-xs uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.4)' }}>{label}</span>
  </div>
);

interface Props {
  section: PageSection;
  accentColor?: string;
  subtitleStyle?: string | null;
  isPremium?: boolean;
}

const CountdownSection = ({ section, accentColor = '#6366f1', subtitleStyle, isPremium = false }: Props) => {
  const title = (section.config?.title as string) || '';
  const targetDateStr = (section.config?.target_date as string) || '';
  const expiredMessage = (section.config?.expired_message as string) || 'This event has passed.';

  const targetDate = targetDateStr ? new Date(targetDateStr) : null;
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() =>
    targetDate ? calcTimeLeft(targetDate) : { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true }
  );
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!targetDate || isNaN(targetDate.getTime())) return;
    setTimeLeft(calcTimeLeft(targetDate));
    intervalRef.current = setInterval(() => setTimeLeft(calcTimeLeft(targetDate)), 1000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [targetDateStr]);

  if (!targetDate || isNaN(targetDate.getTime())) return null;

  return (
    <div className="py-10 px-4 max-w-7xl mx-auto">
      {title && (
        <SectionHeading text={title} accentColor={accentColor} headingStyle={subtitleStyle} isPremium={isPremium} className="mb-8" />
      )}
      <div className="max-w-3xl mx-auto text-center">
        {timeLeft.expired ? (
          <p className="text-lg" style={{ color: 'rgba(255,255,255,0.6)' }}>{expiredMessage}</p>
        ) : (
          <div className="flex justify-center gap-3 sm:gap-5 flex-wrap">
            <Digit value={timeLeft.days} label="Days" accentColor={accentColor} />
            <Digit value={timeLeft.hours} label="Hours" accentColor={accentColor} />
            <Digit value={timeLeft.minutes} label="Minutes" accentColor={accentColor} />
            <Digit value={timeLeft.seconds} label="Seconds" accentColor={accentColor} />
          </div>
        )}
      </div>
    </div>
  );
};

export default CountdownSection;
