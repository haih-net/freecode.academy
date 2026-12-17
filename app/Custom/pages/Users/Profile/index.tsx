import type * as React from 'react'
import { Link } from 'react-router'
import { useAppContext } from 'app/Custom/components/AppContext'
import { CustomLayoutSectionStyled } from 'app/Custom/Layout/styles'
import { UserPageView } from '../User/View'
import { EmailConfirmationNotice } from 'app/Custom/components/EmailConfirmationNotice'

export const ProfilePage: React.FC = () => {
  const { user, userLoading = true } = useAppContext() ?? {}
  return (
    <CustomLayoutSectionStyled>
      {userLoading && !user ? (
        <p role="status">Загрузка профиля…</p>
      ) : user ? (
        <>
          <EmailConfirmationNotice />
          <UserPageView key={user.id} user={user} />
        </>
      ) : (
        <p>
          Для просмотра профиля необходимо <Link to="/signin">войти</Link>.
        </p>
      )}
    </CustomLayoutSectionStyled>
  )
}
