import { useContext } from 'react'
import { UserContextContainer } from '../context/userContextValue'
import { Navigate } from 'react-router-dom'

const PrivateRoute = ({children}) => {
  let {user} = useContext(UserContextContainer)
  if(user?.role == 'admin'){
    return children
  }else{
    return <Navigate to='/'></Navigate>
  }
}

export default PrivateRoute