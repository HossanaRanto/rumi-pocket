"use client";

import { Dropdown, mergeClasses, Option, OptionGroup } from "@fluentui/react-components";
import { ChevronDown16Filled } from "@fluentui/react-icons";
import { Children, isValidElement, useState } from "react";

/**
 * Drop-in replacement for a native <select>: same <option>/<optgroup> children and
 * the same name/value/defaultValue/onChange props, but the open list is our own
 * glass panel instead of the operating system's menu. A hidden input carries the
 * value so forms still submit it.
 *
 * Add data-swatch="#hex" on an <option> to show a colour dot next to it.
 */

type Opt = { value: string; text: string; disabled?: boolean; swatch?: string };
type Group = { label: string; options: Opt[] };
type Item = Opt | Group;

type OptionProps = { value?: string | number; children?: React.ReactNode; disabled?: boolean; "data-swatch"?: string; label?: string };

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function toOpt(el: React.ReactElement<OptionProps>): Opt {
  const text = textOf(el.props.children);
  return {
    value: el.props.value != null ? String(el.props.value) : text,
    text,
    disabled: el.props.disabled,
    swatch: el.props["data-swatch"],
  };
}

function parse(children: React.ReactNode): Item[] {
  const items: Item[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionProps>(child)) return;
    if (child.type === "optgroup") {
      const options: Opt[] = [];
      Children.forEach(child.props.children, (c) => {
        if (isValidElement<OptionProps>(c) && c.type === "option") options.push(toOpt(c));
      });
      items.push({ label: child.props.label ?? "", options });
    } else if (child.type === "option") {
      items.push(toOpt(child));
    }
  });
  return items;
}

const isGroup = (i: Item): i is Group => "options" in i;

export function Select({
  name,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  size = "medium",
  className,
  style,
  id,
  children,
  "aria-label": ariaLabel,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (ev: unknown, data: { value: string }) => void;
  disabled?: boolean;
  required?: boolean;
  size?: "small" | "medium" | "large";
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  children: React.ReactNode;
  "aria-label"?: string;
}) {
  const items = parse(children);
  const flat = items.flatMap((i) => (isGroup(i) ? i.options : [i]));
  const [inner, setInner] = useState(defaultValue ?? flat[0]?.value ?? "");
  const [open, setOpen] = useState(false);
  const current = value ?? inner;
  const selected = flat.find((o) => o.value === current);

  const renderOpt = (o: Opt) => (
    <Option key={o.value} value={o.value} text={o.text} disabled={o.disabled}>
      {o.swatch && <span className="rp-swatch" style={{ backgroundColor: o.swatch }} aria-hidden />}
      {o.text}
    </Option>
  );

  return (
    <>
      <Dropdown
        id={id}
        className={mergeClasses("rp-select", className)}
        style={style}
        size={size}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-required={required || undefined}
        value={selected?.text ?? ""}
        selectedOptions={[current]}
        onOptionSelect={(_, d) => {
          const v = d.optionValue ?? "";
          if (value === undefined) setInner(v);
          onChange?.(undefined, { value: v });
        }}
        open={open}
        onOpenChange={(_, d) => setOpen(d.open)}
        // Escape closes only the list, not a dialog around it.
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) e.stopPropagation();
        }}
        expandIcon={<ChevronDown16Filled />}
        positioning={{ position: "below", align: "start", offset: 6 }}
        listbox={{ className: "rp-listbox" }}
      >
        {items.map((i) =>
          isGroup(i) ? (
            <OptionGroup key={`g-${i.label}`} label={i.label}>
              {i.options.map(renderOpt)}
            </OptionGroup>
          ) : (
            renderOpt(i)
          ),
        )}
      </Dropdown>
      {name && <input type="hidden" name={name} value={current} />}
    </>
  );
}
