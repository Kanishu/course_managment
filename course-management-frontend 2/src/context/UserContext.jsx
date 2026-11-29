import { useEffect, useState } from 'react'
import api from '../api'
import toast from 'react-hot-toast'
import { UserContextContainer } from './userContextValue'

const UserContext = ({children}) => {
    let [user , setUser] = useState(()=>{
        const token = localStorage.getItem('token')
        const savedUser = localStorage.getItem('user')
        if (!token || !savedUser) {
            localStorage.removeItem('token')
            localStorage.removeItem('user')
            return null
        }
        try {
            return JSON.parse(savedUser)
        } catch {
            localStorage.removeItem('token')
            localStorage.removeItem('user')
            return null
        }
    })
    useEffect(() => {
        if (!user) return undefined
        const sendHeartbeat = () => {
            api.patch('/auth/session/heartbeat')
                .then(({ data }) => {
                    if (data.token) localStorage.setItem('token', data.token)
                })
                .catch((error) => {
                    if (error.response?.status !== 401) {
                    console.error('Unable to update app session activity:', error)
                    }
                })
        }
        const heartbeatId = window.setInterval(sendHeartbeat, 30_000)
        const handlePageHide = () => {
            if (localStorage.getItem('loggingOut') === 'true') return
            const token = localStorage.getItem('token')
            if (!token) return
            const body = new Blob([JSON.stringify({ token })], { type: 'text/plain' })
            const url = `${api.defaults.baseURL}/auth/logout-beacon`
            const beaconQueued = navigator.sendBeacon?.(url, body) ?? false
            if (!beaconQueued) {
                fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain' },
                    body: JSON.stringify({ token }),
                    keepalive: true,
                }).catch((error) => console.error('Unable to record app exit:', error))
            }
        }
        window.addEventListener('pagehide', handlePageHide)
        return () => {
            window.clearInterval(heartbeatId)
            window.removeEventListener('pagehide', handlePageHide)
        }
    }, [user])
    let login = (userData, token)=>{
        setUser(userData)
        localStorage.setItem('user', JSON.stringify(userData))
        localStorage.setItem('token', token)
    }
    let logout = async ()=>{
        localStorage.setItem('loggingOut', 'true')
        try {
            await api.post('/auth/logout')
        } catch (error) {
            toast.error(error.response?.data?.message || 'Could not save your sign-out activity.')
        } finally {
            localStorage.removeItem('loggingOut')
            setUser(null)
            localStorage.removeItem('user')
            localStorage.removeItem('token')
        }
        toast.success('Signed out.')
    }

   return (
    <UserContextContainer.Provider value={{user , logout, login}}>
         {children}
    </UserContextContainer.Provider>
  )
}

export default UserContext