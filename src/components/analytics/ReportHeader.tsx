import { toast } from "sonner";
import { useState } from "react";
import {
  Bookmark,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { he, enUS } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SlidingToggleGroup } from "@/components/ui/sliding-toggle-group";
import { CalendarPreviewToggle } from "@/components/dashboard/CalendarPreviewToggle";
import {
  formatLocalDate,
  parseLocalDate,
  getCalendarNavigationBounds,
} from "@/lib/utils/local-date";
import { formatHebrewYear } from "@/lib/halacha/hebrew-numeral";
import { useReportLabels } from "@/hooks/useReportLabels";
import { Sensitive } from "./report-ui";
import type { AnalyticsState } from "@/hooks/useAnalyticsReport";
export function ReportHeader({
  state,
  onExport,
  disabled,
}: {
  state: AnalyticsState;
  onExport: () => void;
  disabled: boolean;
}) {
  const { view, patch, choose, dates, today } = state;
  const { t, i18n, date } = useReportLabels();
  const { selection, offset, custom } = view.filters;
  const [bookmark, showBookmark] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange>();
  const rtl = i18n.dir() === "rtl";
  const navigate = selection === "month" || selection === "maaser";
  const isAnnual = selection === "maaser";
  const year = rtl ? formatHebrewYear(dates.year) : dates.year;
  const customLabel = t("dateRange.custom");
  const bounds = getCalendarNavigationBounds();
  const { preset, isSaved } = state;
  function store(clear = false) {
    const ok = state.savePreset(clear);
    if (ok) {
      toast.success(
        t(clear ? "analytics.report.cleared" : "analytics.report.saved"),
      );
      showBookmark(false);
    } else toast.error(t("analytics.report.unsaved"));
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t("analytics.title")}
        </h2>
        <div className="flex items-center gap-2">
          <CalendarPreviewToggle onChange={(calendar) => patch({ calendar })} />
          <Popover open={bookmark} onOpenChange={showBookmark}>
            <PopoverTrigger asChild>
              <Button
                variant={isSaved ? "secondary" : "ghost"}
                size="icon"
                aria-label={t("analytics.report.save")}
                title={t("analytics.report.save")}
              >
                <Bookmark
                  className={
                    isSaved
                      ? "fill-current text-primary"
                      : preset
                        ? "text-primary"
                        : ""
                  }
                />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="grid max-w-[92vw] gap-3"
              dir={i18n.dir()}
            >
              <h3 className="font-bold">{t("analytics.report.startView")}</h3>
              {preset && (
                <Sensitive className="text-sm">
                  {t("analytics.report." + preset.mode)} ·{" "}
                  {preset.filters.custom ? (
                    <>
                      <bdi>{date(preset.filters.custom.startDate)}</bdi> –{" "}
                      <bdi>{date(preset.filters.custom.endDate)}</bdi>
                    </>
                  ) : preset.filters.offset === -1 ? (
                    t(
                      preset.filters.selection === "month"
                        ? "analytics.report.lastMonth"
                        : "analytics.report.previousMaaser",
                    )
                  ) : preset.filters.offset ? (
                    t("analytics.report.relative", {
                      n: -preset.filters.offset,
                      unit: t(
                        "analytics.report." +
                          (preset.filters.selection === "month"
                            ? "months"
                            : "years"),
                      ),
                    })
                  ) : (
                    t("analytics.report." + preset.filters.selection)
                  )}{" "}
                  ·{" "}
                  {t(
                    (preset.calendar ?? state.calendar) === "hebrew"
                      ? "dateRange.calendarHebrew"
                      : "dateRange.calendarGregorian",
                  )}
                </Sensitive>
              )}
              <p className="text-sm text-foreground/75">
                {t(
                  selection === "custom"
                    ? "analytics.report.fixedNote"
                    : "analytics.report.relativeNote",
                )}
              </p>
              {isSaved ? (
                <p className="font-semibold text-primary">
                  {t("analytics.report.active")}
                </p>
              ) : (
                <Button onClick={() => store()}>
                  {t(
                    preset
                      ? "analytics.report.replace"
                      : "analytics.report.save",
                  )}
                </Button>
              )}
              {preset && !isSaved && (
                <Button
                  variant="outline"
                  onClick={() => {
                    state.applyPreset();
                    showBookmark(false);
                  }}
                >
                  {t("analytics.report.restore")}
                </Button>
              )}
              {preset && (
                <Button variant="ghost" onClick={() => store(true)}>
                  {t("analytics.report.remove")}
                </Button>
              )}
            </PopoverContent>
          </Popover>
          <Button
            aria-label={t("analytics.exportPdf")}
            variant="outline"
            onClick={onExport}
            disabled={disabled}
            className="h-10"
          >
            <Download />
            <span className="hidden sm:inline">{t("analytics.exportPdf")}</span>
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SlidingToggleGroup
          dir={i18n.dir()}
          ariaLabel={t("analytics.report.view")}
          value={view.mode}
          onValueChange={(mode) => patch({ mode })}
          className="w-full sm:w-auto"
          options={[
            { value: "tithe", label: t("analytics.report.tithe") },
            { value: "household", label: t("analytics.report.household") },
          ]}
        />
        <div className="flex w-full flex-wrap items-center gap-1 sm:w-auto">
          {(["month", "year", "maaser", "all"] as const).map((k) => (
            <Button
              key={k}
              id={"period-" + k}
              variant={selection === k && offset === 0 ? "default" : "ghost"}
              aria-pressed={selection === k && offset === 0}
              className="h-11 grow px-1 text-xs sm:px-3 sm:text-sm"
              onClick={() => choose({ selection: k, offset: 0 })}
            >
              {t("analytics.report." + k)}
            </Button>
          ))}
          <Popover
            open={open}
            onOpenChange={(v) => {
              setOpen(v);
              if (v)
                setDraft(
                  custom
                    ? {
                        from: parseLocalDate(custom.startDate),
                        to: parseLocalDate(custom.endDate),
                      }
                    : undefined,
                );
            }}
          >
            <PopoverTrigger asChild>
              <Button
                size="icon"
                variant={selection === "custom" ? "default" : "outline"}
                className="size-10"
                title={customLabel}
                aria-label={customLabel}
              >
                <CalendarDays />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              dir={i18n.dir()}
              className="w-auto max-w-[96vw] max-h-[85dvh] overflow-auto p-2"
            >
              <Calendar
                calendarOverride={state.calendar}
                dir={i18n.dir()}
                mode="range"
                captionLayout="dropdown"
                locale={rtl ? he : enUS}
                defaultMonth={draft?.from}
                startMonth={bounds.startMonth}
                endMonth={parseLocalDate(today)}
                disabled={{ after: parseLocalDate(today) }}
                selected={draft}
                labels={{
                  labelMonthDropdown: () => t("analytics.report.monthPicker"),
                  labelYearDropdown: () => t("analytics.report.yearPicker"),
                  labelNext: () => t("analytics.report.next"),
                  labelPrevious: () => t("analytics.report.prev"),
                }}
                onSelect={(_, day) =>
                  setDraft((old) =>
                    old?.from && !old.to
                      ? {
                          from: day < old.from ? day : old.from,
                          to: day < old.from ? old.from : day,
                        }
                      : { from: day },
                  )
                }
              />
              <div className="flex items-center justify-between gap-3">
                <Button variant="ghost" onClick={() => setDraft(undefined)}>
                  {t("analytics.report.clear")}
                </Button>
                <Button
                  disabled={!draft?.from}
                  onClick={() => {
                    if (draft?.from)
                      choose({
                        selection: "custom",
                        offset: 0,
                        custom: {
                          startDate: formatLocalDate(draft.from),
                          endDate: formatLocalDate(draft.to ?? draft.from),
                        },
                      });
                    setOpen(false);
                  }}
                >
                  {t("analytics.report.apply")}
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex min-h-10 w-full min-w-0 flex-wrap items-center justify-center gap-x-2 sm:justify-start">
          {navigate && (
            <Button
              size="icon"
              variant="outline"
              aria-label={t("analytics.report.prev")}
              disabled={dates.range.startDate <= "1960-01-01"}
              onClick={() => choose({ ...view.filters, offset: offset - 1 })}
            >
              <ChevronRight className="ltr:rotate-180" />
            </Button>
          )}
          <Sensitive className="min-w-0 flex-1 text-center font-semibold lg:flex-none lg:text-start">
            {isAnnual && (
              <>
                {year} ·{" "}
                {offset === 0 && <>{t("analytics.report.toDate")} · </>}
              </>
            )}
            {selection === "all" ? (
              t("dateRange.all")
            ) : (
              <>
                <bdi dir={i18n.dir()}>
                  {date(
                    dates.range.startDate,
                    view.filters.selection === "maaser",
                  )}
                </bdi>{" "}
                –{" "}
                <bdi dir={i18n.dir()}>
                  {date(
                    dates.range.endDate,
                    view.filters.selection === "maaser",
                  )}
                </bdi>
              </>
            )}
          </Sensitive>
          {navigate && (
            <Button
              size="icon"
              variant="outline"
              aria-label={t("analytics.report.next")}
              disabled={offset >= 0}
              onClick={() => choose({ ...view.filters, offset: offset + 1 })}
            >
              <ChevronLeft className="ltr:rotate-180" />
            </Button>
          )}
          {selection === "month" && offset === 0 && (
            <Button
              variant="link"
              className="basis-full px-1 lg:basis-auto"
              onClick={() => choose({ selection: "month", offset: -1 })}
            >
              {t("analytics.report.lastMonth")}
            </Button>
          )}
          {offset < 0 && (
            <Button
              variant="link"
              className="basis-full px-1 lg:basis-auto"
              onClick={() => choose({ selection, offset: 0 })}
            >
              {t("analytics.report.current")}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}
