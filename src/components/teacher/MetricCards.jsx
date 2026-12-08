import {
  Users,
  UserRoundX,
  TrendingUp,
  ShieldCheck,
} from "lucide-react";

const iconMap = {
  students: Users,
  risk: UserRoundX,
  growing: TrendingUp,
  stable: ShieldCheck,
};

const MetricCards = ({ metrics = [], columns = 4 }) => {
  const gridColumns = columns === 5
    ? "sm:grid-cols-3 xl:grid-cols-5"
    : "lg:grid-cols-4";

  return (
    <div className={`grid grid-cols-2 gap-3 ${gridColumns}`}>
      {metrics.map((metric) => {
        const Icon =  iconMap[metric?.type] || Users;
        const cardContent = (
          <>
            <div className="flex items-start justify-between">
              <p className="text-xs font-medium text-[#60708A]">
                {metric.label}
              </p>
              {metric?.type && 
              <Icon
                size={16}
                strokeWidth={1.8}
                className={metric?.iconClassName}
              />}
            </div>

            <p className="mt-2 text-2xl font-semibold leading-none text-[#102746]">
              {metric.value}
            </p>

            <p className="mt-2 text-xs text-[#71809A]">
              {metric.description}
            </p>
          </>
        );

        const cardClass = "w-full rounded-lg border border-[#E5EAF1] bg-white p-4";
        return metric.onClick ? (
          <button
            key={metric.label}
            type="button"
            onClick={metric.onClick}
            aria-label={metric.actionLabel || metric.label}
            className={`${cardClass} text-left transition hover:border-[#9CB7E5] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]`}
          >
            {cardContent}
          </button>
        ) : (
          <div key={metric.label} className={cardClass}>
            {cardContent}
          </div>
        );
      })}
    </div>
  );
};

export default MetricCards;