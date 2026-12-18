import { styled } from '@linaria/react'
import { theme } from 'app/Custom/theme'

export const EmailConfirmationNoticeStyled = styled.section`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
  padding: 16px 20px;
  border: 1px solid ${theme.colors.warning};
  border-radius: 12px;
  background: ${theme.colors.warningBg};
  color: ${theme.colors.text.primary};
  font-size: 14px;
  line-height: 1.5;
  h2 {
    margin: 0 0 6px;
    font-size: 16px;
    font-weight: 700;
  }
  p {
    margin: 0;
  }
  p + p {
    margin-top: 6px;
  }
  .email-confirmation-text {
    min-width: 0;
    flex: 1 1 320px;
  }
  button {
    flex-shrink: 0;
  }
  .email-confirmation-link {
    margin-top: 8px;
    padding: 0;
    border: 0;
    background: none;
    color: ${theme.colors.link};
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }
  .email-confirmation-form {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
    max-width: 240px;
  }
  .email-confirmation-form label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: ${theme.colors.text.secondary};
  }
  .email-confirmation-form input {
    padding: 8px 12px;
    border: 1px solid ${theme.colors.border};
    border-radius: 8px;
    background: white;
    font-size: 20px;
    letter-spacing: 4px;
    color: ${theme.colors.text.primary};
  }
  .email-confirmation-form button {
    align-self: flex-start;
  }
`
