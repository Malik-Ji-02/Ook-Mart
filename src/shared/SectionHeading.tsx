import { Icon } from './Icon';

export function SectionHeading({
  title,
  sub,
  action,
  fn,
}: {
  title: string;
  sub: string;
  action?: string;
  fn?: () => void;
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {action && (
        <button className="text-button" onClick={fn}>
          {action}
          <Icon name="arrow" size={16} />
        </button>
      )}
    </div>
  );
}
