import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from 'react'

export function Modal({ title, close, children, wide = false }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className={`dialog ${wide ? 'wide-dialog' : ''}`} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); close() }}>
    <h2 id={id}>{title}</h2>
    {children}
  </dialog>
}

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="field">{label}<input name={props.name ?? label} {...props} /></label>
}

export function Select({ label, values, ...props }: { label: string; values: readonly string[]; defaultValue?: string; value?: string; onChange?: (value: string) => void }) {
  return <label className="field">{label}<select aria-label={label} name={label} defaultValue={props.defaultValue} value={props.value} onChange={props.onChange ? (e) => props.onChange?.(e.target.value) : undefined}>{values.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
}

export function TextArea({ label, defaultValue = '', placeholder, required = false }: { label: string; defaultValue?: string; placeholder?: string; required?: boolean }) {
  return <label className="field">{label}<textarea name={label} defaultValue={defaultValue} placeholder={placeholder} required={required} rows={4} maxLength={100000} /></label>
}

export function CheckField({ label, defaultChecked, name = label }: { label: string; defaultChecked?: boolean; name?: string }) {
  return <label className="check-row"><input type="checkbox" name={name} defaultChecked={defaultChecked} />{label}</label>
}

export const valueOf = (data: FormData, name: string) => String(data.get(name) ?? '').trim()
export const listOf = (data: FormData, name: string) => [...new Set(valueOf(data, name).split(/[\n,]+/).map((entry) => entry.trim()).filter(Boolean))]
