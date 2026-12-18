import { styled } from '@linaria/react'
import { theme } from 'app/Custom/theme'
import { CallsStyled } from 'app/Custom/components/Calls/styles'
import {
  CustomLayoutStyled,
  CustomLayoutMainStyled,
} from 'app/Custom/Layout/styles'
import { FooterStyled } from 'app/Custom/Layout/Footer/styles'
import { ChatWidgetContainer } from 'app/Custom/components/Chat/ChatWidget/styles'

export const CallRoomStyled = styled(CallsStyled)`
  .call-page-title {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  body:has(&[data-active='true']) ${CustomLayoutStyled} {
    height: 100dvh;
    min-height: 0;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
  }
  body:has(&[data-active='true']) ${CustomLayoutMainStyled} {
    min-height: 0;
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    padding: 0;
    margin: 0;
    max-width: unset;
  }
  body:has(&[data-active='true'])
    ${FooterStyled},
    body:has(&[data-active='true'])
    ${ChatWidgetContainer} {
    display: none;
  }
  &[data-active='true'] {
    max-width: none;
    min-height: 0;
    height: 100%;
    padding: 0;
    margin: 0;
  }
  .session-journal {
    margin-top: 24px;
  }
  .session-journal > div {
    padding-top: 18px;
  }
  .session-summary {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin: 0 0 20px;
  }
  .session-summary div {
    padding: 14px;
    border: 1px solid ${theme.colors.border};
    border-radius: 12px;
  }
  .session-summary dt {
    color: ${theme.colors.text.secondary};
    font-size: 0.85rem;
  }
  .session-summary dd {
    margin: 6px 0 0;
    font-size: 1.5rem;
    font-weight: 800;
  }
  .session-table-wrap {
    margin-bottom: 16px;
    overflow-x: auto;
  }
  .session-table {
    width: 100%;
    border-collapse: collapse;
  }
  .session-table caption {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .session-table th,
  .session-table td {
    padding: 10px 12px;
    border-bottom: 1px solid ${theme.colors.border};
    text-align: left;
    vertical-align: top;
  }
  .session-table thead th {
    color: ${theme.colors.text.secondary};
    font-size: 0.85rem;
    white-space: nowrap;
  }
  .session-table tbody th {
    min-width: 120px;
    overflow-wrap: anywhere;
  }
  .session-table time,
  .session-table td span {
    white-space: nowrap;
  }
  @media (max-width: 520px) {
    .session-summary {
      grid-template-columns: minmax(0, 1fr);
    }
  }
`
