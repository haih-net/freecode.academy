import { styled } from '@linaria/react'
import { FormStyled } from '../../Form/styles'
import { theme } from '../../../theme'

export const SignInFormStyled = styled(FormStyled)`
  p {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
  }
`

/** Переключатель режимов входа: выглядит как ссылка, ведёт себя как кнопка. */
export const SignInSwitchStyled = styled.button`
  align-self: center;
  padding: 0;
  border: none;
  background: none;
  color: ${theme.colors.text.secondary};
  font: inherit;
  font-size: 14px;
  text-decoration: underline;
  cursor: pointer;
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
`
