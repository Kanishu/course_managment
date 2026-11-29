import { useContext } from 'react'
import { UserContextContainer } from '../context/userContextValue'
import { Navigate } from 'react-router-dom'

// The component is available only to signed-in users.

const ProtectedRoute = ({children}) => {
    let {user} = useContext(UserContextContainer)
    if(user){
        return children
    }else{
        return <Navigate to='/login'/>
    }

}

export default ProtectedRoute