import { styled } from '@linaria/react'
import { theme } from 'app/Custom/theme'

export const ConfirmContactPageStyled = styled.section`
  max-width: 640px;
  margin: 48px auto;
  padding: 32px 24px;
  border: 1px solid ${theme.colors.border};
  border-radius: 16px;
  background: white;
  text-align: center;
  h1 {
    margin: 0 0 16px;
    font-size: 22px;
  }
  p {
    margin: 0 0 12px;
    color: ${theme.colors.text.secondary};
  }
  a {
    color: ${theme.colors.link};
  }
`
