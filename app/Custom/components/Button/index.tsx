import type * as React from 'react'
import { ButtonStyled } from './styles'
export interface ButtonProps extends React.ComponentPropsWithRef<'button'> {
  variant?: 'primary' | 'secondary' | 'danger' | 'warning' | 'success' | 'ghost'
  /**
   * `icon` — квадратная кнопка-иконка без фона и подписи.
   * Цвет по-прежнему задаётся через `variant`.
   */
  size?: 'normal' | 'small' | 'icon'
}
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'normal',
  type = 'button',
  ...props
}) => (
  <ButtonStyled
    {...props}
    type={type}
    data-variant={variant}
    data-size={size}
  />
)
