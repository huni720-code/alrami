import { useNavigate } from 'react-router-dom'
import { AuthPage } from '../components/AuthPage'
import SignUpForm from '../components/SignUpForm'
import { afterAuth } from '../lib/draft'

export default function Register() {
  const navigate = useNavigate()
  return (
    <AuthPage title="새로 가입" back="/login">
      <SignUpForm submitLabel="가입하기" onDone={() => navigate(afterAuth(), { replace: true })} />
    </AuthPage>
  )
}
