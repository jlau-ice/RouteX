"use client";

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { AppConfig, CustomRule } from "@/lib/types";
import { MAIN_GROUP } from "@/lib/policies";
import {
  addressRules,
  baseRuleOverride,
  prependRules,
  retargetRaw,
} from "@/lib/routing-editor";
import {
  Empty,
  Field,
  Icon,
  MultiTarget,
  TargetOptions,
  Sheet,
  type TargetSection,
} from "./ui";

const TYPES = [
  ["DOMAIN-SUFFIX", "域名及子域名"],
  ["DOMAIN", "精确域名"],
  ["DOMAIN-KEYWORD", "域名关键词"],
  ["IP-CIDR", "IP / 网段"],
  ["RAW", "完整规则"],
] as const;
type Props = {
  config: AppConfig;
  setConfig: Dispatch<SetStateAction<AppConfig>>;
  sections: TargetSection[];
  counts: Record<string, number>;
  mapped: (category: string) => string[];
  onMapping: (category: string, targets: string[]) => void;
  onNotice: (text: string, error?: boolean) => void;
};

function BaseRuleBrowser({
  config,
  setConfig,
  sections,
  onNotice,
}: Pick<Props, "config" | "setConfig" | "sections" | "onNotice">) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{
    rules: { raw: string; type: string; value: string; target: string }[];
    total: number;
    page: number;
    pages: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(
          `/api/rules?q=${encodeURIComponent(query)}&page=${page}`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error("默认规则读取失败，请稍后重试");
        const result = await response.json();
        if (!controller.signal.aborted) setData(result);
      } catch (error) {
        if (!controller.signal.aborted) setError((error as Error).message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, page]);
  return (
    <section className="panel rule-library">
      <div className="panel-heading">
        <div>
          <h2>默认规则明细</h2>
          <p>选择新出口后，系统会在「我的规则」顶部添加覆盖规则。</p>
        </div>
        <span className="state-badge">
          {data?.total.toLocaleString() ?? "…"} 条
        </span>
      </div>
      <div className="search-input">
        <Icon name="search" />
        <input
          aria-label="搜索默认规则"
          type="search"
          placeholder="搜索域名、IP 或类别，例如 github.com"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
      </div>
      {error && (
        <p role="alert" className="inline-note">
          {error}
        </p>
      )}
      <div className="base-rule-list" aria-busy={loading}>
        {loading ? (
          <p role="status" className="muted">
            正在查找规则…
          </p>
        ) : (
          data?.rules.map((rule, index) => {
            const override = config.customRules.find(
              (item) =>
                item.enabled !== false &&
                item.type === "RAW" &&
                retargetRaw(item.value, rule.target) === rule.raw,
            );
            return (
              <article className="base-rule-item" key={`${rule.raw}-${index}`}>
                <div>
                  <span className="rule-type-tag">{rule.type}</span>
                  <strong>{rule.value}</strong>
                  <small>
                    {override
                      ? `已覆盖 → ${override.group}`
                      : `默认 → ${rule.target}`}
                  </small>
                </div>
                {rule.type === "MATCH" ? (
                  <span className="muted small">请到「分类策略」调整</span>
                ) : (
                  <select
                    aria-label={`覆盖规则 ${rule.value}`}
                    value=""
                    onChange={(event) => {
                      const next = baseRuleOverride(
                        rule.raw,
                        event.target.value,
                      );
                      const updated = prependRules(config, [next]);
                      if (updated.customRules.length > 2000) {
                        onNotice("个人规则最多支持 2,000 条", true);
                        return;
                      }
                      setConfig(updated);
                      onNotice(`已为 ${rule.value} 添加优先规则，发布后生效。`);
                    }}
                  >
                    <option value="" disabled>
                      指定其他出口…
                    </option>
                    <TargetOptions sections={sections} />
                  </select>
                )}
              </article>
            );
          })
        )}
        {!loading && data?.total === 0 && (
          <Empty
            title="默认模板没有这条记录"
            description="可以在「我的规则」粘贴地址，单独指定出口。"
          />
        )}
      </div>
      <div className="rule-pagination">
        <span className="muted small">
          第 {data?.page ?? 1} / {data?.pages ?? 1} 页 · 每页 30 条
        </span>
        <div>
          <button
            className="button small-button"
            disabled={loading || page <= 1}
            onClick={() => setPage(page - 1)}
          >
            上一页
          </button>
          <button
            className="button small-button"
            disabled={loading || !data || page >= data.pages}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </button>
        </div>
      </div>
    </section>
  );
}

const targetLabel = (value: string) =>
  value === "DIRECT" ? "直连" : value === "REJECT" ? "拦截" : value;
function retarget(rule: CustomRule, group: string) {
  return {
    ...rule,
    group,
    value: rule.type === "RAW" ? retargetRaw(rule.value, group) : rule.value,
  };
}
function TargetList({
  sections,
  current,
  choose,
}: {
  sections: TargetSection[];
  current: string;
  choose: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const results = sections
    .map((section) => ({
      ...section,
      values: section.values.filter((value) =>
        (value + targetLabel(value))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((s) => s.values.length);
  return (
    <>
      <div className="search-input">
        <Icon name="search" />
        <input
          type="search"
          autoFocus
          placeholder="搜索策略组、订阅或节点"
          aria-label="查找出口"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="exit-list">
        {results.map((section) => (
          <div key={section.label}>
            <h3>{section.label}</h3>
            {section.values.map((value) => (
              <button
                key={value}
                aria-pressed={current === value}
                onClick={() => choose(value)}
              >
                {targetLabel(value)}
                {current === value && <Icon name="check" />}
              </button>
            ))}
          </div>
        ))}
        {!results.length && <p>没有匹配的出口</p>}
      </div>
    </>
  );
}
function RuleEditor({
  rule,
  index,
  total,
  sections,
  onClose,
  onSave,
  onDelete,
}: {
  rule?: CustomRule;
  index: number;
  total: number;
  sections: TargetSection[];
  onClose: () => void;
  onSave: (rules: CustomRule[], position: number) => void;
  onDelete: () => void;
}) {
  const [mode, setMode] = useState(rule ? "manual" : "quick");
  const [draft, setDraft] = useState<CustomRule>(
    rule ?? {
      type: "DOMAIN-SUFFIX",
      value: "",
      note: "",
      group: "DIRECT",
      enabled: true,
    },
  );
  const [position, setPosition] = useState(String(index + 1));
  const [error, setError] = useState("");
  const [choosing, setChoosing] = useState(false);
  const quick = mode === "quick";
  const choose = (group: string) => {
    setDraft(quick ? { ...draft, group } : retarget(draft, group));
    setChoosing(false);
  };
  const save = () => {
    try {
      if (!draft.value.trim()) throw new Error("请填写需要匹配的地址或规则");
      if (
        rule &&
        (!Number.isInteger(Number(position)) ||
          Number(position) < 1 ||
          Number(position) > total)
      )
        throw new Error("请输入 1 到 " + total + " 之间的优先级");
      const additions = quick
        ? addressRules(draft.value, draft.group, draft.note)
        : [draft];
      onSave(additions, Number(position) - 1);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Sheet
      title={choosing ? "选择出口" : rule ? "编辑规则" : "添加规则"}
      onClose={choosing ? () => setChoosing(false) : onClose}
    >
      {choosing ? (
        <>
          <TargetList
            sections={sections}
            current={draft.group}
            choose={choose}
          />
          <button className="button" onClick={() => setChoosing(false)}>
            返回编辑
          </button>
        </>
      ) : (
        <>
          {!rule && (
            <div className="segments">
              <button
                aria-pressed={quick}
                onClick={() => {
                  setMode("quick");
                  setError("");
                }}
              >
                快速添加
              </button>
              <button
                aria-pressed={!quick}
                onClick={() => {
                  setMode("manual");
                  setError("");
                }}
              >
                手动配置
              </button>
            </div>
          )}
          {!quick && (
            <div className="form-grid">
              <Field label="匹配方式">
                <select
                  value={draft.type}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      type: e.target.value as CustomRule["type"],
                    })
                  }
                >
                  {TYPES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              {rule && (
                <Field label={"优先级（1 – " + total + "）"}>
                  <input
                    type="number"
                    min={1}
                    max={total}
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                  />
                </Field>
              )}
            </div>
          )}
          <Field
            label={
              quick
                ? "域名、网址或 IP"
                : draft.type === "RAW"
                  ? "完整规则"
                  : "匹配内容"
            }
            hint={
              quick
                ? "每行一个，自动识别域名和 IP。只保留主机地址，相同规则将更新并置顶。"
                : draft.type === "RAW"
                  ? "每行一条，实际出口以规则内容为准。切换出口将应用到全部行。"
                  : "每行一项，按上方匹配方式处理。"
            }
          >
            <textarea
              autoFocus
              spellCheck={false}
              rows={4}
              value={draft.value}
              onChange={(e) => {
                setError("");
                setDraft({ ...draft, value: e.target.value });
              }}
              placeholder={
                quick
                  ? "example.com\n192.168.0.0/16"
                  : draft.type === "RAW"
                    ? "DOMAIN,example.com,DIRECT"
                    : "example.com"
              }
            />
          </Field>
          <div className="field">
            <span>使用出口</span>
            <div className="purpose">
              {["DIRECT", "REJECT"].map((value) => (
                <button
                  key={value}
                  aria-pressed={draft.group === value}
                  onClick={() => choose(value)}
                >
                  <Icon name={value === "DIRECT" ? "bolt" : "ban"} />
                  {targetLabel(value)}
                </button>
              ))}
              <button
                aria-pressed={!["DIRECT", "REJECT"].includes(draft.group)}
                onClick={() => setChoosing(true)}
              >
                <Icon name="nodes" />
                <span>
                  {["DIRECT", "REJECT"].includes(draft.group)
                    ? "指定出口"
                    : draft.group}
                </span>
                <Icon name="down" />
              </button>
            </div>
          </div>
          <Field label="备注（选填）">
            <input
              value={draft.note ?? ""}
              maxLength={200}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              placeholder="例如 公司内网"
            />
          </Field>
          {error && (
            <p role="alert" className="danger-text">
              {error}
            </p>
          )}
          <div className="sheet-actions">
            {rule && (
              <button className="text-button danger-text" onClick={onDelete}>
                <Icon name="trash" />
                删除规则
              </button>
            )}
            <button className="button" onClick={onClose}>
              取消
            </button>
            <button className="button primary" onClick={save}>
              {rule ? "保存修改" : "添加到顶部"}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

function PersonalRules({
  config,
  setConfig,
  sections,
  onNotice,
}: Pick<Props, "config" | "setConfig" | "sections" | "onNotice">) {
  const rules = config.customRules;
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [exit, setExit] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [targets, setTargets] = useState<number[]>([]);
  const [undo, setUndo] = useState<CustomRule[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        input.current?.select();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);
  const matches = rules
    .map((rule, index) => ({ rule, index }))
    .filter(
      ({ rule }) =>
        (!state || (state === "off") === (rule.enabled === false)) &&
        (!exit || exit === rule.group) &&
        [
          rule.value,
          rule.note,
          rule.group,
          targetLabel(rule.group),
          rule.type,
          TYPES.find((t) => t[0] === rule.type)?.[1],
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  const reset = () => {
    setQuery("");
    setState("");
    setExit("");
    setSelected([]);
  };
  const commit = (next: CustomRule[]) => {
    setUndo(rules);
    setSelected([]);
    if (!next.some((r) => r.group === exit)) setExit("");
    setConfig((prev) => ({ ...prev, customRules: next }));
  };
  const change = (ids: number[], action: (rule: CustomRule) => CustomRule) => {
    const set = new Set(ids);
    commit(rules.map((r, i) => (set.has(i) ? action(r) : r)));
  };
  const remove = (ids: number[]) => {
    if (
      !window.confirm(
        "删除选中的 " + ids.length + " 条规则？发布后将不再匹配这些规则。",
      )
    )
      return;
    const set = new Set(ids);
    commit(rules.filter((_, i) => !set.has(i)));
    setEditing(null);
  };
  const save = (additions: CustomRule[], position: number) => {
    let next: CustomRule[];
    if (editing === -1) {
      next = prependRules(config, additions).customRules;
      if (next.length > 2000) throw new Error("个人规则最多支持 2,000 条");
      reset();
    } else if (editing !== null) {
      next = rules.slice();
      next.splice(editing, 1);
      next.splice(position, 0, additions[0]);
    } else return;
    commit(next);
    setEditing(null);
    onNotice(
      editing === -1
        ? "已添加到顶部，发布后生效。"
        : "修改已保留，发布后生效。",
    );
  };
  const chosen = new Set(selected);
  const all = matches.length > 0 && matches.every((m) => chosen.has(m.index));
  const enabled = rules.filter((r) => r.enabled !== false).length;
  const filterActive = !!(query || state || exit);
  return (
    <>
      <section className="panel personal">
        <div className="rule-tools">
          <div className="search-input">
            <Icon name="search" />
            <input
              ref={input}
              type="search"
              aria-label="搜索我的规则"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected([]);
              }}
              placeholder="搜索地址、备注或出口"
            />
            {!query && <kbd>⌘ K</kbd>}
          </div>
          <select
            aria-label="按出口筛选"
            value={exit}
            onChange={(e) => {
              setExit(e.target.value);
              setSelected([]);
            }}
          >
            <option value="">全部出口</option>
            {[...new Set(rules.map((r) => r.group))]
              .filter(Boolean)
              .map((value) => (
                <option key={value} value={value}>
                  {targetLabel(value)}
                </option>
              ))}
          </select>
          <select
            aria-label="按状态筛选"
            value={state}
            onChange={(e) => {
              setState(e.target.value);
              setSelected([]);
            }}
          >
            <option value="">全部状态</option>
            <option value="on">已启用</option>
            <option value="off">已暂停</option>
          </select>
          <button className="button primary" onClick={() => setEditing(-1)}>
            <Icon name="plus" />
            添加规则
          </button>
        </div>
        <div className="rules-meta">
          {selected.length ? (
            <>
              <b>已选 {selected.length} 条</b>
              <button onClick={() => setTargets(selected)}>改出口</button>
              <button
                onClick={() =>
                  change(selected, (r) => ({ ...r, enabled: true }))
                }
              >
                启用
              </button>
              <button
                onClick={() =>
                  change(selected, (r) => ({ ...r, enabled: false }))
                }
              >
                暂停
              </button>
              <button className="danger-text" onClick={() => remove(selected)}>
                删除
              </button>
              <button onClick={() => setSelected([])}>取消</button>
            </>
          ) : (
            <>
              <span>
                {filterActive
                  ? "找到 " + matches.length + " 条"
                  : "启用 " +
                    enabled +
                    " 条 · 暂停 " +
                    (rules.length - enabled) +
                    " 条"}
              </span>
              {filterActive ? (
                <button onClick={reset}>清除筛选</button>
              ) : (
                <span>按优先级从上到下匹配，首条命中生效</span>
              )}
              {undo && (
                <button
                  className="undo"
                  onClick={() => {
                    commit(undo);
                    setUndo(null);
                    reset();
                  }}
                >
                  撤销上一步
                </button>
              )}
            </>
          )}
        </div>
        <div className="rule-line labels">
          <input
            type="checkbox"
            aria-label="全选匹配规则"
            checked={all}
            disabled={!matches.length}
            ref={(el) => {
              if (el) el.indeterminate = !!selected.length && !all;
            }}
            onChange={() => setSelected(all ? [] : matches.map((m) => m.index))}
          />
          <span>顺序</span>
          <span>匹配地址 / 备注</span>
          <span className="type-column">匹配方式</span>
          <span>出口</span>
          <span>启用</span>
          <span />
        </div>
        {matches.map(({ rule, index }) => {
          const paused = rule.enabled === false;
          const lines = rule.value.trim().split(/\r?\n/).filter(Boolean);
          const kind =
            rule.group === "DIRECT"
              ? "direct"
              : rule.group === "REJECT"
                ? "reject"
                : "custom";
          return (
            <article
              className={
                "rule-line item" +
                (paused ? " paused" : "") +
                (chosen.has(index) ? " checked" : "")
              }
              key={index}
            >
              <input
                type="checkbox"
                checked={chosen.has(index)}
                aria-label={"选择规则 " + (index + 1)}
                onChange={() =>
                  setSelected(
                    chosen.has(index)
                      ? selected.filter((n) => n !== index)
                      : [...selected, index],
                  )
                }
              />
              <button
                className="order"
                title="修改优先级"
                onClick={() => setEditing(index)}
              >
                {String(index + 1).padStart(2, "0")}
              </button>
              <button className="rule-title" onClick={() => setEditing(index)}>
                <strong>
                  {lines[0] || "未填写内容"}
                  {lines.length > 1 && " +" + (lines.length - 1)}
                </strong>
                {rule.note && <small>{rule.note}</small>}
              </button>
              <span className="type-column">
                {TYPES.find((t) => t[0] === rule.type)?.[1]}
              </span>
              <button
                className={"exit " + kind}
                aria-label={"规则 " + (index + 1) + " 出口"}
                title={rule.group}
                onClick={() => setTargets([index])}
              >
                <Icon
                  name={
                    kind === "direct"
                      ? "bolt"
                      : kind === "reject"
                        ? "ban"
                        : "nodes"
                  }
                />
                <span>{targetLabel(rule.group) || "指定出口"}</span>
                <Icon name="down" />
              </button>
              <label className="switch">
                <input
                  type="checkbox"
                  aria-label={"启用规则 " + (index + 1)}
                  checked={!paused}
                  onChange={() =>
                    change([index], (r) => ({ ...r, enabled: paused }))
                  }
                />
                <span />
              </label>
              <button
                className="icon-button edit"
                aria-label={"编辑规则 " + (index + 1)}
                onClick={() => setEditing(index)}
              >
                <Icon name="pencil" />
              </button>
            </article>
          );
        })}
        {!matches.length && (
          <Empty
            title={rules.length ? "没有符合条件的规则" : "还没有个人规则"}
            description={
              rules.length
                ? "换个关键词或清除筛选条件。"
                : "默认模板已生效。添加规则后，指定的地址会优先使用你选择的出口。"
            }
          />
        )}
      </section>
      {editing !== null && (
        <RuleEditor
          rule={rules[editing]}
          index={editing}
          total={rules.length}
          sections={sections}
          onClose={() => setEditing(null)}
          onSave={save}
          onDelete={() => remove([editing])}
        />
      )}
      {!!targets.length && (
        <Sheet
          title={
            targets.length === 1
              ? "更改出口"
              : "更改 " + targets.length + " 条规则的出口"
          }
          onClose={() => setTargets([])}
        >
          <TargetList
            sections={sections}
            current={targets.length === 1 ? rules[targets[0]].group : ""}
            choose={(value) => {
              change(targets, (r) => retarget(r, value));
              setTargets([]);
            }}
          />
        </Sheet>
      )}
    </>
  );
}
export default function RulesWorkspace({
  config,
  setConfig,
  sections,
  counts,
  mapped,
  onMapping,
  onNotice,
}: Props) {
  const [tab, setTab] = useState(0);
  const [categoryQuery, setCategoryQuery] = useState("");
  const allSections = [
    ...sections,
    {
      label: "默认分类策略",
      values: Object.keys(counts).filter((c) => c !== MAIN_GROUP),
    },
  ];
  return (
    <div className="routing">
      <div className="segments" aria-label="规则视图">
        {["我的规则", "分类策略", "默认规则"].map((label, i) => (
          <button
            key={label}
            aria-pressed={tab === i}
            onClick={() => setTab(i)}
          >
            {label}
            {i === 0 && <span>{config.customRules.length}</span>}
          </button>
        ))}
      </div>
      {tab === 0 ? (
        <PersonalRules
          config={config}
          setConfig={setConfig}
          sections={allSections}
          onNotice={onNotice}
        />
      ) : tab === 2 ? (
        <BaseRuleBrowser
          config={config}
          setConfig={setConfig}
          sections={allSections}
          onNotice={onNotice}
        />
      ) : (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>按类别统一调整</h2>
              <p>
                日常出口可以保留订阅组，也可以选择具体节点。第一项是默认目标。
              </p>
            </div>
            <button
              className="button small-button"
              onClick={() => {
                if (
                  !window.confirm(
                    "重置全部分类策略和日常出口？个人规则将保留。",
                  )
                )
                  return;
                setConfig((previous) => ({ ...previous, ruleMapping: [] }));
                onNotice("分类策略已恢复默认，个人规则保留。");
              }}
            >
              恢复分类默认值
            </button>
          </div>
          <div className="search-input">
            <Icon name="search" />
            <input
              aria-label="搜索规则类别"
              placeholder="搜索类别，例如 Steam、国内…"
              value={categoryQuery}
              onChange={(event) => setCategoryQuery(event.target.value)}
            />
          </div>
          {Object.keys(counts)
            .filter((category) =>
              category.toLowerCase().includes(categoryQuery.toLowerCase()),
            )
            .map((category) => (
              <div className="rule-row" key={category}>
                <div>
                  <strong>{category}</strong>
                  <small>
                    {config.ruleMapping.some(
                      (entry) => entry.category === category,
                    )
                      ? "已自定义"
                      : "模板默认策略"}
                  </small>
                </div>
                <span className="mono muted">
                  {counts[category].toLocaleString()}
                </span>
                <MultiTarget
                  selected={mapped(category)}
                  sections={sections.map((section) => ({
                    ...section,
                    values: section.values.filter(
                      (value) => value !== category,
                    ),
                  }))}
                  onChange={(targets) => onMapping(category, targets)}
                />
              </div>
            ))}
        </section>
      )}
    </div>
  );
}
