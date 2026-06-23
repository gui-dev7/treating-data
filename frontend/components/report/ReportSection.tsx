interface ReportSectionProps {
  title: string;
  paragraphs: string[];
}

export function ReportSection({ title, paragraphs }: ReportSectionProps) {
  return (
    <section className="panel p-5">
      <h3 className="text-base font-semibold text-app-text">{title}</h3>
      <div className="mt-4 space-y-3">
        {paragraphs.map((paragraph, index) => (
          <p key={index} className="text-sm leading-6 text-app-muted">
            {paragraph}
          </p>
        ))}
      </div>
    </section>
  );
}
