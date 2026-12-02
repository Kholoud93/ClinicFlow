import type { ChangeEvent } from 'react'
import { Input } from '../ui/Input.tsx'

type SearchInputProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label: string
}

export function SearchInput({ value, onChange, placeholder, label }: SearchInputProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.target.value)
  }

  return (
    <Input
      label={label}
      hideLabel
      name="search"
      type="search"
      value={value}
      placeholder={placeholder ?? label}
      onChange={handleChange}
    />
  )
}
