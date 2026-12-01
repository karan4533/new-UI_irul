import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import EnterMarksForm from './Components/EnterMarksForm'
import { addMarksEntry, MARKS_ENTRY_LIVE_UNAVAILABLE } from './enterMarksData'
import { FeedbackState } from '../../../../Common/ui'
import { isLiveApiEnabled } from '../../../../services/api/tokenStore'

const AddEnterMarks = () => {
    const navigate = useNavigate()
    const [error, setError] = useState('')

    const handleSave = (values) => {
        if (isLiveApiEnabled()) {
            setError(MARKS_ENTRY_LIVE_UNAVAILABLE)
            return
        }
        addMarksEntry(values)
        navigate('/coordinator/marks-results/enter-marks')
    }

    return (
        <section>
            <div className='bg-white rounded-2xl shadow-md p-4'>
                <h2 className='text-xl font-semibold text-black'>Enter Marks Information</h2>
                {error ? <FeedbackState compact kind='error' title='Marks not saved' description={error} className='mt-4' /> : null}
                <EnterMarksForm onSubmit={handleSave} />
            </div>

            <div className='flex sm:justify-end justify-center gap-x-4 mt-6'>
                <button
                    type='button'
                    onClick={() => navigate('/coordinator/marks-results/enter-marks')}
                    className='bg-white text-[#515DEF] text-sm text-center px-12 py-2 rounded-md border border-[#515DEF] hover:bg-[#515DEF] hover:text-white hover:border-[#515DEF] transition-all duration-200 cursor-pointer md:w-auto w-full'
                >
                    Discard Changes
                </button>
                <button
                    type='submit'
                    form='enter-marks-form'
                    className='bg-[#515DEF] text-white text-sm text-center px-12 py-2 rounded-md border border-[#515DEF] hover:opacity-90 transition-all duration-200 cursor-pointer md:w-auto w-full'
                >
                    Save Changes
                </button>
            </div>
        </section>
    )
}

export default AddEnterMarks
